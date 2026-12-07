"""FeedbackIQ baseline ML service.

A small FastAPI service that exposes the scikit-learn baseline used by the
Spring Boot backend when Gemini/Vertex AI credentials are not configured.

Endpoints
---------
GET  /health   -> service status and loaded model name
GET  /metrics  -> real held-out metrics computed by app/train.py
POST /analyze  -> sentiment and category predictions for a batch of texts

The service trains its models on first start if no artifacts are present.
"""

from __future__ import annotations

import hmac
import json
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import List

import joblib
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import duckdb_store
from app import external_dataset
from app import external_train
from app import model_store
from app import registry as model_registry
from app.train import (
    active_metrics,
    ensure_trained,
    load_active_models,
    promotion_rule,
    registry_snapshot,
    retrain_check_interval_seconds,
    retrain_enabled,
    retrain_threshold,
    rollback as rollback_model,
    run_training_cycle,
    train,
)

MODEL_NAME = "tfidf-logistic-regression"

_state: dict = {}
_state_lock = threading.Lock()
_sync_lock = threading.Lock()
_sync_stop = threading.Event()
_sync_thread: threading.Thread | None = None

_retrain_lock = threading.Lock()
_retrain_stop = threading.Event()
_retrain_thread: threading.Thread | None = None

_external_lock = threading.Lock()


def _retrain_enabled() -> bool:
    return retrain_enabled()


def _retrain_threshold() -> int:
    return retrain_threshold()


def _retrain_interval_seconds() -> int:
    return retrain_check_interval_seconds()


def _default_retrain_status() -> dict:
    threshold = _retrain_threshold()
    return {
        "enabled": _retrain_enabled(),
        "status": "IDLE",
        "activeVersion": None,
        "eligibleLabels": None,
        "lastEvaluatedLabelCount": 0,
        "threshold": threshold,
        "nextThreshold": threshold,
        "labelsUntilRetrain": None,
        "lastCheckedAt": None,
        "lastTrainingStartedAt": None,
        "lastTrainingFinishedAt": None,
        "lastDecision": None,
        "lastReason": "Automatic retraining waits for the first scheduled check.",
        "lastError": None,
        "lastVersion": None,
        "lastPromoted": None,
        "requireHumanAdjudicatedTest": False,
        "promotionRule": promotion_rule(),
        "checkIntervalSeconds": _retrain_interval_seconds(),
    }


def _load_active_models():
    return load_active_models()


def _set_active_models(sentiment_model, category_model, metrics: dict) -> None:
    with _state_lock:
        _state["sentiment"] = sentiment_model
        _state["category"] = category_model
        _state["metrics"] = metrics


def _active_models():
    with _state_lock:
        return _state.get("sentiment"), _state.get("category")


def _refresh_retrain_counters(result: dict | None = None) -> dict:
    """Merge live registry counters into the retrain status document."""
    status = dict(_state.get("retrain") or _default_retrain_status())
    snapshot = registry_snapshot()
    status.update(
        {
            "enabled": snapshot.get("retrainEnabled"),
            "activeVersion": snapshot.get("activeVersion"),
            "eligibleLabels": snapshot.get("eligibleLabels"),
            "lastEvaluatedLabelCount": snapshot.get("lastEvaluatedLabelCount"),
            "threshold": snapshot.get("retrainThreshold"),
            "nextThreshold": snapshot.get("nextThreshold"),
            "labelsUntilRetrain": snapshot.get("labelsUntilRetrain"),
            "minDatasetSize": snapshot.get("minDatasetSize"),
            "checkIntervalSeconds": snapshot.get("checkIntervalSeconds"),
            "requireHumanAdjudicatedTest": snapshot.get("requireHumanAdjudicatedTest"),
            "promotionRule": snapshot.get("promotionRule"),
            "lastCheckedAt": model_registry.now_iso(),
        }
    )
    if result:
        status["lastTriggered"] = bool(result.get("triggered"))
        status["lastReason"] = result.get("reason") or status.get("lastReason")
        if result.get("triggered"):
            status["lastVersion"] = result.get("version")
            status["lastPromoted"] = bool(result.get("promoted"))
            status["lastDecision"] = "PROMOTED" if result.get("promoted") else "REJECTED"
            status["lastDurationMs"] = result.get("durationMs")
            if result.get("error"):
                status["lastError"] = result.get("error")
        else:
            status["lastTriggered"] = False
    try:
        model_store.persist_state(status)
    except Exception:
        pass
    _state["retrain"] = status
    return status


def _run_retrain_once(force: bool = False) -> dict:
    """Run one champion/challenger cycle, then refresh the cached status document."""
    if not _retrain_lock.acquire(blocking=False):
        return {"triggered": False, "reason": "A retraining run is already in progress."}
    status = dict(_state.get("retrain") or _default_retrain_status())
    status.update(
        {
            "status": "TRAINING" if force else "CHECKING",
            "lastTrainingStartedAt": model_registry.now_iso(),
            "lastError": None,
        }
    )
    _state["retrain"] = status
    try:
        result = run_training_cycle(
            trigger="manual" if force else "scheduled",
            force=force,
            threshold=_retrain_threshold(),
        )
        if result.get("triggered") and result.get("promoted"):
            # Swap the in-memory models only after a positive promotion decision.
            models = _load_active_models()
            if models is not None:
                _set_active_models(models[0], models[1], active_metrics())
        status = _refresh_retrain_counters(result)
        if result.get("triggered"):
            status["status"] = "ERROR" if result.get("error") else (
                "PROMOTED" if result.get("promoted") else "REJECTED"
            )
            status["lastTrainingFinishedAt"] = model_registry.now_iso()
        else:
            status["status"] = "IDLE"
        # Persist the final decision. `_refresh_retrain_counters` persisted the
        # intermediate CHECKING/TRAINING state, so without this the MySQL state
        # row would keep saying TRAINING after the job already finished.
        try:
            model_store.persist_state(status)
        except Exception:
            pass
        _state["retrain"] = status
        return result
    except Exception as exc:  # keep the scheduler alive and report the failure
        status = dict(_state.get("retrain") or _default_retrain_status())
        status.update(
            {
                "status": "ERROR",
                "lastError": str(exc),
                "lastReason": f"Retraining failed: {exc}",
                "lastTrainingFinishedAt": model_registry.now_iso(),
            }
        )
        try:
            model_store.persist_state(status)
        except Exception:
            pass
        _state["retrain"] = status
        return {"triggered": False, "reason": f"Retraining failed: {exc}"}
    finally:
        _retrain_lock.release()


def _retrain_loop() -> None:
    # Initial delay lets the service finish loading the active model first.
    _retrain_stop.wait(min(15, _retrain_interval_seconds()))
    while not _retrain_stop.is_set():
        try:
            _run_retrain_once(force=False)
        except Exception:
            pass
        _retrain_stop.wait(_retrain_interval_seconds())


def _duckdb_error_body(operation: str, exc: Exception) -> dict:
    return {
        "status": "error",
        "engine": "duckdb",
        "operation": operation,
        "message": f"DuckDB analytics operation '{operation}' failed: {exc}",
    }


def _run_sync_once(source: str = "manual") -> dict:
    with _sync_lock:
        result = duckdb_store.sync_from_mysql()
        result["source"] = source
        return result


def _sync_loop(interval_seconds: int) -> None:
    # Initial delay avoids hammering during startup; first manual/API call still works.
    _sync_stop.wait(min(5, interval_seconds))
    while not _sync_stop.is_set():
        try:
            _run_sync_once(source="auto")
        except Exception:
            # Failure is recorded in DuckDB sync_state by duckdb_store; keep loop alive.
            pass
        _sync_stop.wait(interval_seconds)


@asynccontextmanager
async def lifespan(_: FastAPI):
    global _sync_thread, _retrain_thread
    # Recover any training job that was RUNNING when the process last stopped.
    model_store.ensure_schema()
    model_store.recover_interrupted_jobs()

    metrics = ensure_trained()
    models = _load_active_models()
    if models is None:
        # Last resort: force a fresh model so the service never starts without one.
        train()
        models = _load_active_models()
    if models is not None:
        _state["sentiment"] = models[0]
        _state["category"] = models[1]
    _state["metrics"] = metrics
    _state["retrain"] = _default_retrain_status()
    _refresh_retrain_counters()

    auto_enabled = os.getenv("FEEDBACKIQ_DUCKDB_AUTO_SYNC", "true").lower() in {"1", "true", "yes", "on"}
    interval = int(os.getenv("FEEDBACKIQ_DUCKDB_SYNC_INTERVAL_SECONDS", "30"))
    if auto_enabled:
        _sync_stop.clear()
        _sync_thread = threading.Thread(target=_sync_loop, args=(max(5, interval),), daemon=True, name="duckdb-auto-sync")
        _sync_thread.start()

    if _retrain_enabled():
        _retrain_stop.clear()
        _retrain_thread = threading.Thread(target=_retrain_loop, daemon=True, name="auto-retrain")
        _retrain_thread.start()

    yield

    _sync_stop.set()
    _retrain_stop.set()
    if _sync_thread and _sync_thread.is_alive():
        _sync_thread.join(timeout=2)
    if _retrain_thread and _retrain_thread.is_alive():
        _retrain_thread.join(timeout=5)
    _sync_thread = None
    _retrain_thread = None
    _state.clear()


app = FastAPI(
    title="FeedbackIQ ML Service",
    version="1.0.0",
    description="scikit-learn sentiment and category models trained on real labelled feedback "
                "from the MySQL source of truth.",
    lifespan=lifespan,
)


@app.middleware("http")
async def require_api_key(request, call_next):
    """Optional shared-secret protection for a directly exposed ML service.

    The service is normally only reachable from the Spring Boot backend. When
    ``FEEDBACKIQ_ML_API_KEY`` is set, every endpoint except ``/health`` (used by
    the container healthcheck) requires the same value in ``X-API-Key``. Leaving
    the variable empty keeps the previous local-development behaviour.
    """
    expected = (
        os.getenv("FEEDBACKIQ_ML_API_KEY", "").strip()
        or os.getenv("LOCAL_ML_API_KEY", "").strip()
    )
    if expected and request.url.path != "/health":
        provided = request.headers.get("X-API-Key", "")
        if not hmac.compare_digest(provided, expected):
            return JSONResponse(
                status_code=401,
                content={"status": "error", "message": "Invalid or missing ML API key"},
            )
    return await call_next(request)


class AnalyzeRequest(BaseModel):
    texts: List[str] = Field(default_factory=list)


class Prediction(BaseModel):
    sentiment: str
    confidence: float
    category: str
    categoryConfidence: float


class AnalyzeResponse(BaseModel):
    predictions: List[Prediction]
    model: str


@app.get("/health")
def health() -> dict:
    metrics = active_metrics()
    snapshot = registry_snapshot()
    retrain = _state.get("retrain") or {}
    return {
        "status": "ok",
        "model": MODEL_NAME,
        "datasetType": metrics.get("datasetType", "SYNTHETIC"),
        "trainedAt": metrics.get("trainedAt"),
        "activeVersion": snapshot.get("activeVersion"),
        "version": metrics.get("version") or snapshot.get("activeVersion"),
        "retrainEnabled": snapshot.get("retrainEnabled"),
        "eligibleLabels": snapshot.get("eligibleLabels"),
        "nextThreshold": snapshot.get("nextThreshold"),
        "retrainStatus": retrain.get("status"),
    }


@app.get("/metrics")
def metrics() -> dict:
    data = dict(active_metrics())
    snapshot = registry_snapshot()
    data.setdefault("version", snapshot.get("activeVersion"))
    data["activeVersion"] = snapshot.get("activeVersion")
    data["retrain"] = _state.get("retrain")
    return data


@app.post("/train")
def retrain(force: bool = True) -> dict:
    """Manual retrain. By default it bypasses the champion comparison but still
    validates artifacts and keeps the champion if anything fails."""
    result = _run_retrain_once(force=force)
    if result.get("error"):
        raise HTTPException(status_code=500, detail=result.get("reason") or result.get("error"))
    return result


@app.post("/retrain")
def retrain_gated(force: bool = False) -> dict:
    """Run one gated retrain check. ``force=true`` bypasses the gate."""
    return _run_retrain_once(force=force)


@app.get("/training/status")
def training_status() -> dict:
    status = _refresh_retrain_counters()
    status["promotionRule"] = promotion_rule()
    return status


@app.get("/model/versions")
def model_versions() -> dict:
    snapshot = registry_snapshot()
    snapshot["retrain"] = _state.get("retrain")
    return snapshot


@app.get("/models")
def models() -> dict:
    snapshot = registry_snapshot()
    snapshot["retrain"] = _state.get("retrain")
    return snapshot


@app.get("/models/active")
def active_model() -> dict:
    snapshot = registry_snapshot()
    return {
        "activeVersion": snapshot.get("activeVersion"),
        "activeEntry": snapshot.get("activeEntry"),
        "metrics": active_metrics(),
        "retrain": _state.get("retrain"),
    }


@app.get("/models/history")
def models_history(limit: int = 50) -> dict:
    return {
        "history": model_store.load_history(max(1, min(200, limit))),
        "activeVersion": model_registry.load_registry().get("activeVersion"),
    }


@app.post("/models/{version}/rollback")
def rollback_endpoint(version: str) -> dict:
    try:
        outcome = rollback_model(version)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    models = _load_active_models()
    if models is not None:
        _set_active_models(models[0], models[1], outcome.get("metrics") or active_metrics())
    _state["retrain"] = _refresh_retrain_counters()
    return outcome


# ---------------------------------------------------------------------------
# External sentiment dataset (separate from the teacher-label retrain path)
# ---------------------------------------------------------------------------
class ExternalTrainRequest(BaseModel):
    mode: str = Field(default="both", description="external_only, combined, or both")
    promote: bool = Field(default=True, description="register and promote the selected challenger")
    quick: bool = Field(default=False, description="use a smaller tuning sample")
    force: bool = Field(default=False, description="force promotion after smoke tests")
    forceDownload: bool = Field(default=False, description="ignore the cached dataset")
    reportPath: str | None = Field(default=None, description="optional JSON report path")


@app.get("/external/dataset/status")
def external_dataset_status() -> dict:
    """Return the cached external dataset manifest, or an unavailable status."""
    return external_dataset.dataset_status()


@app.post("/external/dataset/prepare")
def external_dataset_prepare(force: bool = False) -> dict:
    """Download and validate the configured external dataset."""
    try:
        dataset = external_dataset.prepare_external_dataset(force=force)
        return {"status": "ok", **dataset.summary()}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.post("/external/train")
def external_train_endpoint(request: ExternalTrainRequest) -> dict:
    """Tune, train and optionally promote an external sentiment challenger."""
    if not _external_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="An external training run is already in progress.")
    try:
        dataset = external_dataset.prepare_external_dataset(force=request.forceDownload)
        modes = (
            ["external_only", "combined"]
            if str(request.mode).strip().lower() == "both"
            else [str(request.mode).strip().lower()]
        )
        report = external_train.run_experiment(
            modes,
            promote=request.promote,
            quick=request.quick,
            force=request.force,
            external=dataset,
        )
        if request.reportPath:
            external_train.write_report(report, request.reportPath)
        if report.get("registration"):
            models = _load_active_models()
            if models is not None:
                _set_active_models(models[0], models[1], active_metrics())
        _state["retrain"] = _refresh_retrain_counters()
        return report
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
    finally:
        _external_lock.release()


@app.get("/external/evaluation/latest")
def external_evaluation_latest() -> dict:
    """Return the most recent external-dataset evaluation recorded in the registry."""
    return external_train.evaluate_latest_external_version()


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(request: AnalyzeRequest) -> AnalyzeResponse:
    if not request.texts:
        raise HTTPException(status_code=400, detail="texts must contain at least one item")
    if len(request.texts) > 200:
        raise HTTPException(status_code=400, detail="a maximum of 200 texts can be analysed per request")

    sentiment_model, category_model = _active_models()
    if sentiment_model is None or category_model is None:
        raise HTTPException(status_code=503, detail="models are not loaded yet")

    cleaned = [text.strip() for text in request.texts]
    for index, text in enumerate(cleaned):
        if not text:
            raise HTTPException(status_code=400, detail=f"text at index {index} is empty")

    sentiment_probabilities = sentiment_model.predict_proba(cleaned)
    sentiment_classes = list(sentiment_model.classes_)
    category_probabilities = category_model.predict_proba(cleaned)
    category_classes = list(category_model.classes_)

    predictions: List[Prediction] = []
    for sentiment_row, category_row in zip(sentiment_probabilities, category_probabilities):
        sentiment_index = int(sentiment_row.argmax())
        category_index = int(category_row.argmax())
        predictions.append(
            Prediction(
                sentiment=str(sentiment_classes[sentiment_index]),
                confidence=round(float(sentiment_row[sentiment_index]), 4),
                category=str(category_classes[category_index]),
                categoryConfidence=round(float(category_row[category_index]), 4),
            )
        )
    return AnalyzeResponse(predictions=predictions, model=MODEL_NAME)


@app.get("/duckdb/health")
def duckdb_health() -> dict:
    try:
        con = duckdb_store.get_connection()
        return {
            "status": "ok",
            "engine": "duckdb",
            "path": str(duckdb_store.duckdb_path()),
            "tables": [row[0] for row in con.execute(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'main' ORDER BY table_name"
            ).fetchall()],
        }
    except Exception as exc:
        return JSONResponse(status_code=503, content=_duckdb_error_body("health", exc))


@app.post("/duckdb/sync")
def duckdb_sync() -> dict:
    try:
        result = _run_sync_once(source="manual")
        return result
    except Exception as exc:
        return JSONResponse(status_code=503, content=_duckdb_error_body("sync", exc))


@app.get("/duckdb/sync/status")
def duckdb_sync_status() -> dict:
    try:
        with _sync_lock:
            con = duckdb_store.get_connection()
            status = duckdb_store.sync_status(con)
            con.close()
        return {
            "status": "ok",
            "engine": "duckdb",
            "autoSyncEnabled": os.getenv("FEEDBACKIQ_DUCKDB_AUTO_SYNC", "true").lower() in {"1", "true", "yes", "on"},
            "intervalSeconds": int(os.getenv("FEEDBACKIQ_DUCKDB_SYNC_INTERVAL_SECONDS", "30")),
            **status,
        }
    except Exception as exc:
        return JSONResponse(status_code=503, content=_duckdb_error_body("sync_status", exc))


@app.get("/duckdb/analytics/overview")
def duckdb_overview() -> dict:
    try:
        con = duckdb_store.get_connection()
        return duckdb_store.overview(con)
    except Exception as exc:
        return JSONResponse(status_code=503, content=_duckdb_error_body("overview", exc))


@app.get("/duckdb/analytics/trends")
def duckdb_trends(granularity: str = "day") -> list:
    try:
        con = duckdb_store.get_connection()
        return duckdb_store.trends(con, granularity=granularity)
    except Exception as exc:
        return JSONResponse(status_code=503, content=_duckdb_error_body("trends", exc))


@app.get("/duckdb/analytics/categories")
def duckdb_categories() -> list:
    try:
        con = duckdb_store.get_connection()
        return duckdb_store.category_distribution(con)
    except Exception as exc:
        return JSONResponse(status_code=503, content=_duckdb_error_body("categories", exc))
from app.cfpb import importer as cfpb_importer
from app.cfpb import train as cfpb_train

class CfpbImportRequest(BaseModel):
    sourcePath: str = Field(default=os.getenv("FEEDBACKIQ_CFPB_SOURCE", ""))
    maxRecords: int = Field(default=5000, ge=1, le=200000)
    batchSize: int = Field(default=500, ge=50, le=5000)

class CfpbTrainRequest(BaseModel):
    maxRecords: int = Field(default=5000, ge=200, le=200000)
    testSize: float = Field(default=0.2, gt=0.05, lt=0.5)

class CfpbPredictRequest(BaseModel):
    product: str = ""
    sub_product: str = ""
    issue: str = ""
    sub_issue: str = ""
    state: str = ""
    submitted_via: str = ""
    tags: str = ""

@app.get('/cfpb/preview')
def cfpb_preview(sourcePath: str = os.getenv("FEEDBACKIQ_CFPB_SOURCE", ""), limit: int = 5):
    try:
        return cfpb_importer.preview_source(sourcePath, limit=limit)
    except Exception as exc:
        return JSONResponse(status_code=400, content={"status":"error","message":str(exc)})

@app.post('/cfpb/import')
def cfpb_import(req: CfpbImportRequest):
    try:
        return cfpb_importer.import_cfpb(source_path=req.sourcePath, max_records=req.maxRecords, batch_size=req.batchSize)
    except Exception as exc:
        return JSONResponse(status_code=400, content={"status":"error","message":str(exc)})

@app.get('/cfpb/dataset/summary')
def cfpb_summary():
    try:
        return cfpb_importer.dataset_summary()
    except Exception as exc:
        return JSONResponse(status_code=500, content={"status":"error","message":str(exc)})

@app.post('/cfpb/ml/train')
def cfpb_train_model(req: CfpbTrainRequest):
    try:
        return cfpb_train.train(max_records=req.maxRecords, test_size=req.testSize)
    except Exception as exc:
        return JSONResponse(status_code=500, content={"status":"error","message":str(exc)})

@app.get('/cfpb/ml/status')
def cfpb_ml_status():
    return cfpb_train.status()

@app.post('/cfpb/ml/predict')
def cfpb_predict(req: CfpbPredictRequest):
    return cfpb_train.predict(req.product, req.sub_product, req.issue, req.sub_issue, req.state, req.submitted_via, req.tags)
