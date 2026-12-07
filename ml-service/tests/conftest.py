"""Shared pytest fixtures for the model retraining tests.

These fixtures isolate the model registry and artifact directory in a temporary
folder and replace the MySQL persistence layer with no-ops. That keeps the
champion/challenger tests deterministic and prevents them from touching the
developer's real model registry or database.
"""

from __future__ import annotations

import json

import joblib
import pytest


@pytest.fixture
def isolated_models(tmp_path, monkeypatch):
    from app import evaluation, model_store, registry, train

    model_dir = tmp_path / "models"
    versions_dir = model_dir / "versions"
    model_dir.mkdir()

    monkeypatch.setattr(registry, "MODEL_DIR", model_dir)
    monkeypatch.setattr(registry, "VERSIONS_DIR", versions_dir)
    monkeypatch.setattr(registry, "REGISTRY_PATH", model_dir / "registry.json")

    monkeypatch.setattr(train, "MODEL_DIR", model_dir)
    monkeypatch.setattr(train, "MODEL_PATH", model_dir / "sentiment_model.joblib")
    monkeypatch.setattr(train, "CATEGORY_MODEL_PATH", model_dir / "category_model.joblib")
    monkeypatch.setattr(train, "METRICS_PATH", model_dir / "metrics.json")

    monkeypatch.setenv("ML_HUMAN_TEST_SET_PATH", str(tmp_path / "human_test_set.jsonl"))
    monkeypatch.setenv("ML_REQUIRE_HUMAN_ADJUDICATED_TEST", "false")
    monkeypatch.setenv("ML_MIN_TEST_SAMPLES", "10")
    monkeypatch.setenv("ML_HOLDOUT_PERCENT", "20")
    monkeypatch.setenv("ML_RETRAIN_ENABLED", "true")
    monkeypatch.setenv("ML_RETRAIN_THRESHOLD", "200")
    monkeypatch.setenv("ML_RETRAIN_MIN_DATASET_SIZE", "200")
    monkeypatch.setenv("ML_GUARDRAIL_MIN_SUPPORT", "5")

    # Never write to MySQL during unit tests.
    monkeypatch.setattr(model_store, "ensure_schema", lambda: True)
    monkeypatch.setattr(model_store, "start_job", lambda **kwargs: 1)
    monkeypatch.setattr(model_store, "finish_job", lambda *args, **kwargs: None)
    monkeypatch.setattr(model_store, "record_version", lambda *args, **kwargs: None)
    monkeypatch.setattr(model_store, "update_version_status", lambda *args, **kwargs: None)
    monkeypatch.setattr(model_store, "persist_state", lambda *args, **kwargs: None)
    monkeypatch.setattr(model_store, "recover_interrupted_jobs", lambda: 0)
    monkeypatch.setattr(model_store, "load_history", lambda *args, **kwargs: [])
    monkeypatch.setattr(model_store, "load_state", lambda *args, **kwargs: None)

    return {
        "model_dir": model_dir,
        "versions_dir": versions_dir,
        "tmp_path": tmp_path,
        "registry": registry,
        "train": train,
        "evaluation": evaluation,
        "model_store": model_store,
    }


@pytest.fixture
def api_client(monkeypatch):
    """FastAPI client that does not bootstrap the real registry or MySQL."""
    from fastapi.testclient import TestClient

    from app import main
    from app.train import CATEGORY_MODEL_PATH, METRICS_PATH, MODEL_PATH

    metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    models = (joblib.load(MODEL_PATH), joblib.load(CATEGORY_MODEL_PATH))

    snapshot = {
        "schemaVersion": 1,
        "activeVersion": "v1",
        "activeEntry": {
            "version": "v1",
            "status": "ACTIVE",
            "promoted": True,
            "holdoutAligned": True,
        },
        "versions": [{"version": "v1", "status": "ACTIVE", "promoted": True}],
        "retrainEnabled": False,
        "checkIntervalSeconds": 600,
        "retrainThreshold": 200,
        "minDatasetSize": 200,
        "eligibleLabels": 0,
        "lastEvaluatedLabelCount": 0,
        "nextThreshold": 200,
        "labelsUntilRetrain": 200,
        "requireHumanAdjudicatedTest": False,
        "promotionRule": {"primaryMetric": "sentimentMacroF1"},
    }

    monkeypatch.setattr(main, "ensure_trained", lambda *args, **kwargs: metrics)
    monkeypatch.setattr(main, "_load_active_models", lambda: models)
    monkeypatch.setattr(main, "_retrain_enabled", lambda: False)
    monkeypatch.setattr(main, "_refresh_retrain_counters", lambda *args, **kwargs: main._default_retrain_status())
    monkeypatch.setattr(main, "registry_snapshot", lambda: dict(snapshot))
    monkeypatch.setattr(main.model_store, "ensure_schema", lambda: True)
    monkeypatch.setattr(main.model_store, "recover_interrupted_jobs", lambda: 0)
    monkeypatch.setattr(main.model_store, "load_history", lambda *args, **kwargs: [])
    monkeypatch.setattr(
        main,
        "run_training_cycle",
        lambda **kwargs: {
            "triggered": True,
            "promoted": True,
            "version": "v2",
            "activeVersion": "v2",
            "eligibleLabels": 200,
            "lastEvaluatedLabelCount": 0,
            "newLabels": 200,
            "threshold": 200,
            "nextThreshold": 200,
            "reason": "stub training cycle",
            "durationMs": 1,
            "jobId": 1,
        },
    )
    monkeypatch.setenv("FEEDBACKIQ_DUCKDB_AUTO_SYNC", "false")

    with TestClient(main.app) as client:
        yield client
