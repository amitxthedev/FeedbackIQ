"""API tests for the FeedbackIQ ML service.

These tests exercise the real FastAPI app with the real trained model artifacts.
The registry and MySQL layers are isolated by the ``api_client`` fixture so the
tests never mutate developer data.

Run with:

    python -m pytest -q
"""

import pytest


def test_health_reports_model(api_client):
    response = api_client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["model"] == "tfidf-logistic-regression"
    assert body["datasetType"] in {"REAL", "SYNTHETIC"}
    assert body["activeVersion"] == "v1"
    assert "retrainEnabled" in body


def test_metrics_are_real_and_well_formed(api_client):
    response = api_client.get("/metrics")
    assert response.status_code == 200
    body = response.json()
    assert body["available"] is True
    assert body["datasetType"] in {"REAL", "SYNTHETIC"}
    assert body["trainSize"] > 0
    assert body["testSize"] > 0
    assert 0.0 <= body["accuracy"] <= 1.0
    assert 0.0 <= body["macroF1"] <= 1.0
    assert len(body["confusionMatrix"]) == len(body["labels"])
    assert len(body["perClass"]) == len(body["labels"])
    assert sum(sum(row) for row in body["confusionMatrix"]) == body["testSize"]
    assert "categoryModel" in body
    assert body["categoryModel"]["macroF1"] is not None
    assert body["activeVersion"] == "v1"


def test_analyze_returns_one_prediction_per_text(api_client):
    response = api_client.post(
        "/analyze",
        json={
            "texts": [
                "I cannot log in and the password reset never arrives, this is terrible.",
                "Love the new dashboard, it is fast and easy to use.",
                "How do I change the workspace owner?",
            ]
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["model"] == "tfidf-logistic-regression"
    assert len(body["predictions"]) == 3
    for prediction in body["predictions"]:
        assert prediction["sentiment"] in {"POSITIVE", "NEUTRAL", "NEGATIVE"}
        assert 0.0 <= prediction["confidence"] <= 1.0
        assert prediction["category"]
        assert 0.0 <= prediction["categoryConfidence"] <= 1.0
    assert body["predictions"][0]["sentiment"] == "NEGATIVE"
    assert body["predictions"][1]["sentiment"] == "POSITIVE"


def test_analyze_rejects_empty_batch(api_client):
    response = api_client.post("/analyze", json={"texts": []})
    assert response.status_code == 400


def test_analyze_rejects_blank_text(api_client):
    response = api_client.post("/analyze", json={"texts": ["   "]})
    assert response.status_code == 400


# ---------------------------------------------------------------------------
# Management endpoints (read API). Mutations are protected by the Spring Boot
# admin layer, but the ML service endpoints themselves stay reachable for the
# backend proxy and for local administration.
# ---------------------------------------------------------------------------
def test_training_status_endpoint(api_client):
    response = api_client.get("/training/status")
    assert response.status_code == 200
    body = response.json()
    assert "enabled" in body
    assert "activeVersion" in body
    assert "promotionRule" in body
    assert body["promotionRule"]["primaryMetric"] == "sentimentMacroF1"


def test_models_endpoints(api_client):
    for path in ("/model/versions", "/models"):
        response = api_client.get(path)
        assert response.status_code == 200
        body = response.json()
        assert body["activeVersion"] == "v1"

    response = api_client.get("/models/active")
    assert response.status_code == 200
    body = response.json()
    assert body["activeVersion"] == "v1"
    assert "metrics" in body


def test_model_history_endpoint(api_client):
    response = api_client.get("/models/history", params={"limit": 5})
    assert response.status_code == 200
    body = response.json()
    assert isinstance(body["history"], list)


def test_manual_train_endpoint_still_works(api_client):
    response = api_client.post("/train")
    assert response.status_code == 200
    body = response.json()
    assert body["triggered"] is True
    assert body["activeVersion"] == "v2"


def test_gated_retrain_endpoint_reports_result(api_client):
    response = api_client.post("/retrain", params={"force": False})
    assert response.status_code == 200
    body = response.json()
    assert body["triggered"] is True
    assert body["promoted"] is True


def test_rollback_endpoint_rejects_unknown_version(api_client):
    response = api_client.post("/models/v999/rollback")
    assert response.status_code == 400


def test_api_key_is_enforced_when_configured(api_client, monkeypatch):
    monkeypatch.setenv("FEEDBACKIQ_ML_API_KEY", "test-secret")
    monkeypatch.delenv("LOCAL_ML_API_KEY", raising=False)

    # Health stays open so the container healthcheck can run without the key.
    assert api_client.get("/health").status_code == 200

    assert api_client.get("/metrics").status_code == 401
    assert api_client.post("/analyze", json={"texts": ["Great product"]}).status_code == 401

    response = api_client.get("/metrics", headers={"X-API-Key": "test-secret"})
    assert response.status_code == 200

    wrong = api_client.get("/metrics", headers={"X-API-Key": "wrong"})
    assert wrong.status_code == 401


def test_cfpb_source_path_is_confined(monkeypatch, tmp_path):
    from app.cfpb import importer

    monkeypatch.delenv("FEEDBACKIQ_CFPB_ALLOW_ANY_PATH", raising=False)
    monkeypatch.setenv("FEEDBACKIQ_CFPB_SOURCE_DIR", str(tmp_path))

    with pytest.raises(ValueError):
        importer.resolve_source_path(str(tmp_path.parent / "outside.csv"))

    inside = tmp_path / "complaints.csv"
    inside.write_text("a,b\n1,2\n", encoding="utf-8")
    assert importer.resolve_source_path(str(inside)) == inside.resolve()
