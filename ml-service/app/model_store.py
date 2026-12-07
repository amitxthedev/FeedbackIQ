"""MySQL persistence for model versions, training jobs and retraining state.

The version registry file (``models/registry.json``) remains the authoritative
record next to the artifacts. This module mirrors the same information into
MySQL so training history survives restarts, interrupted jobs can be recovered,
and the Spring Boot management API can expose the history even if the ML service
is briefly unavailable.

Persistence is best-effort: if MySQL is unreachable, training still proceeds and
the registry file keeps the record. Errors are logged, never raised into the
training path.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import uuid
from datetime import datetime, timezone

import pymysql

log = logging.getLogger("feedbackiq.model_store")

STATE_KEY = "default"
_schema_lock = threading.Lock()
_schema_ready = False


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _parse_dt(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value)).astimezone(timezone.utc).replace(tzinfo=None)
    except (ValueError, TypeError):
        return None


def _iso(value) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=timezone.utc).isoformat()
    return str(value)


def _connect():
    return pymysql.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER", "feedbackiq"),
        password=os.getenv("MYSQL_PASSWORD", "feedbackiq"),
        database=os.getenv("MYSQL_DATABASE", "feedbackiq"),
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=5,
        read_timeout=30,
        write_timeout=30,
        autocommit=True,
    )


DDL = [
    """
    CREATE TABLE IF NOT EXISTS ml_model_versions (
        version VARCHAR(32) NOT NULL PRIMARY KEY,
        status VARCHAR(20) NOT NULL,
        trained_at DATETIME(6) NULL,
        created_at DATETIME(6) NOT NULL,
        dataset_type VARCHAR(20) NULL,
        data_source VARCHAR(120) NULL,
        example_count INT NULL,
        training_records INT NULL,
        test_records INT NULL,
        evaluated_label_count INT NULL,
        new_labels_since_previous INT NULL,
        dataset_fingerprint VARCHAR(64) NULL,
        training_dataset_fingerprint VARCHAR(64) NULL,
        evaluation_dataset_kind VARCHAR(40) NULL,
        evaluation_fingerprint VARCHAR(64) NULL,
        human_adjudicated TINYINT(1) NOT NULL DEFAULT 0,
        vectorizer_version VARCHAR(80) NULL,
        sentiment_classifier_version VARCHAR(80) NULL,
        category_classifier_version VARCHAR(80) NULL,
        sentiment_accuracy DOUBLE NULL,
        sentiment_macro_precision DOUBLE NULL,
        sentiment_macro_recall DOUBLE NULL,
        sentiment_macro_f1 DOUBLE NULL,
        category_accuracy DOUBLE NULL,
        category_macro_precision DOUBLE NULL,
        category_macro_recall DOUBLE NULL,
        category_macro_f1 DOUBLE NULL,
        promoted TINYINT(1) NOT NULL DEFAULT 0,
        promotion_reason TEXT NULL,
        previous_champion_version VARCHAR(32) NULL,
        training_duration_ms BIGINT NULL,
        artifact_dir VARCHAR(255) NULL,
        metrics_json LONGTEXT NULL,
        updated_at DATETIME(6) NOT NULL,
        INDEX idx_ml_version_created (created_at),
        INDEX idx_ml_version_status (status)
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS ml_training_jobs (
        id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        job_key VARCHAR(64) NOT NULL UNIQUE,
        status VARCHAR(24) NOT NULL,
        trigger_type VARCHAR(24) NOT NULL,
        started_at DATETIME(6) NOT NULL,
        finished_at DATETIME(6) NULL,
        eligible_labels INT NULL,
        new_labels INT NULL,
        threshold INT NULL,
        previous_champion_version VARCHAR(32) NULL,
        candidate_version VARCHAR(32) NULL,
        promoted TINYINT(1) NULL,
        reason TEXT NULL,
        error TEXT NULL,
        duration_ms BIGINT NULL,
        metrics_json LONGTEXT NULL,
        INDEX idx_ml_job_status (status),
        INDEX idx_ml_job_started (started_at)
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS ml_retraining_state (
        state_key VARCHAR(64) NOT NULL PRIMARY KEY,
        active_version VARCHAR(32) NULL,
        last_evaluated_label_count INT NULL,
        retrain_threshold INT NULL,
        last_checked_at DATETIME(6) NULL,
        last_training_started_at DATETIME(6) NULL,
        last_training_finished_at DATETIME(6) NULL,
        last_status VARCHAR(24) NULL,
        last_reason TEXT NULL,
        last_error TEXT NULL,
        updated_at DATETIME(6) NOT NULL
    )
    """,
]


def ensure_schema() -> bool:
    global _schema_ready
    if _schema_ready:
        return True
    with _schema_lock:
        if _schema_ready:
            return True
        try:
            connection = _connect()
            try:
                with connection.cursor() as cursor:
                    for statement in DDL:
                        cursor.execute(statement)
                _schema_ready = True
                return True
            finally:
                connection.close()
        except Exception as exc:
            log.warning("MySQL model registry schema unavailable: %s", exc)
            return False


def available() -> bool:
    try:
        connection = _connect()
        connection.close()
        return True
    except Exception:
        return False


def recover_interrupted_jobs() -> int:
    """Mark jobs left RUNNING by a crash/restart as INTERRUPTED.

    The active champion is never touched here; the model registry still points at
    the last successfully promoted version.
    """
    if not ensure_schema():
        return 0
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE ml_training_jobs SET status='INTERRUPTED', finished_at=%s, "
                    "reason='Service restarted while this training job was running.' "
                    "WHERE status='RUNNING'",
                    (_now(),),
                )
                recovered = cursor.rowcount
                if recovered:
                    cursor.execute(
                        "UPDATE ml_retraining_state SET last_status='IDLE', "
                        "last_reason='Recovered an interrupted training job after restart; "
                        "the active champion was kept.', updated_at=%s WHERE state_key=%s",
                        (_now(), STATE_KEY),
                    )
            return int(recovered or 0)
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not recover interrupted training jobs: %s", exc)
        return 0


def start_job(
    *,
    trigger: str,
    eligible_labels: int,
    threshold: int,
    new_labels: int,
    previous_champion_version: str | None,
) -> int | None:
    """Persist a RUNNING job, refusing to create a duplicate running job."""
    if not ensure_schema():
        return None
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT id FROM ml_training_jobs WHERE status='RUNNING' LIMIT 1")
                if cursor.fetchone():
                    return None
                cursor.execute(
                    "INSERT INTO ml_training_jobs "
                    "(job_key, status, trigger_type, started_at, eligible_labels, new_labels, threshold, "
                    "previous_champion_version) VALUES (%s, 'RUNNING', %s, %s, %s, %s, %s, %s)",
                    (
                        uuid.uuid4().hex,
                        trigger,
                        _now(),
                        eligible_labels,
                        new_labels,
                        threshold,
                        previous_champion_version,
                    ),
                )
                return int(cursor.lastrowid)
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not persist training job start: %s", exc)
        return None


def finish_job(
    job_id: int | None,
    *,
    status: str,
    candidate_version: str | None,
    promoted: bool | None,
    reason: str | None,
    error: str | None,
    duration_ms: int | None,
    metrics: dict | None,
) -> None:
    if job_id is None or not ensure_schema():
        return
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE ml_training_jobs SET status=%s, finished_at=%s, candidate_version=%s, "
                    "promoted=%s, reason=%s, error=%s, duration_ms=%s, metrics_json=%s WHERE id=%s",
                    (
                        status,
                        _now(),
                        candidate_version,
                        None if promoted is None else bool(promoted),
                        reason,
                        error,
                        duration_ms,
                        json.dumps(metrics) if metrics else None,
                        job_id,
                    ),
                )
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not persist training job result: %s", exc)


def record_version(entry: dict, metrics: dict, *, new_labels: int | None = None,
                   training_duration_ms: int | None = None) -> None:
    """Upsert a model version row from the registry entry + full metrics."""
    if not ensure_schema():
        return
    evaluation = metrics.get("evaluationDataset") or {}
    category = metrics.get("categoryModel") or {}
    promotion = entry.get("promotion") or {}
    now = _now()
    values = (
        entry.get("version"),
        entry.get("status", "REJECTED"),
        _parse_dt(entry.get("trainedAt")),
        _parse_dt(entry.get("createdAt")) or now,
        entry.get("datasetType"),
        entry.get("dataSource"),
        entry.get("exampleCount"),
        entry.get("trainingRecords"),
        entry.get("testRecords"),
        entry.get("evaluatedLabelCount"),
        new_labels,
        metrics.get("datasetFingerprint"),
        metrics.get("trainingDatasetFingerprint"),
        evaluation.get("kind"),
        evaluation.get("fingerprint"),
        1 if evaluation.get("humanAdjudicated") else 0,
        metrics.get("vectorizerVersion"),
        metrics.get("sentimentClassifierVersion"),
        metrics.get("categoryClassifierVersion"),
        metrics.get("accuracy"),
        metrics.get("macroPrecision"),
        metrics.get("macroRecall"),
        metrics.get("macroF1"),
        category.get("accuracy"),
        category.get("macroPrecision"),
        category.get("macroRecall"),
        category.get("macroF1"),
        1 if promotion.get("promoted") else 0,
        promotion.get("reason"),
        promotion.get("previousVersion"),
        training_duration_ms,
        entry.get("artifactDir"),
        json.dumps(metrics),
        now,
    )
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO ml_model_versions "
                    "(version, status, trained_at, created_at, dataset_type, data_source, example_count, "
                    "training_records, test_records, evaluated_label_count, new_labels_since_previous, "
                    "dataset_fingerprint, training_dataset_fingerprint, evaluation_dataset_kind, "
                    "evaluation_fingerprint, human_adjudicated, vectorizer_version, "
                    "sentiment_classifier_version, category_classifier_version, sentiment_accuracy, "
                    "sentiment_macro_precision, sentiment_macro_recall, sentiment_macro_f1, "
                    "category_accuracy, category_macro_precision, category_macro_recall, category_macro_f1, "
                    "promoted, promotion_reason, previous_champion_version, training_duration_ms, "
                    "artifact_dir, metrics_json, updated_at) "
                    "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,"
                    "%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) "
                    "ON DUPLICATE KEY UPDATE status=VALUES(status), promoted=VALUES(promoted), "
                    "promotion_reason=VALUES(promotion_reason), metrics_json=VALUES(metrics_json), "
                    "updated_at=VALUES(updated_at)",
                    values,
                )
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not persist model version %s: %s", entry.get("version"), exc)


def update_version_status(version: str, status: str) -> None:
    if not version or not ensure_schema():
        return
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE ml_model_versions SET status=%s, updated_at=%s WHERE version=%s",
                    (status, _now(), version),
                )
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not update model version %s status: %s", version, exc)


def persist_state(state: dict) -> None:
    if not ensure_schema():
        return
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO ml_retraining_state "
                    "(state_key, active_version, last_evaluated_label_count, retrain_threshold, "
                    "last_checked_at, last_training_started_at, last_training_finished_at, last_status, "
                    "last_reason, last_error, updated_at) "
                    "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) "
                    "ON DUPLICATE KEY UPDATE active_version=VALUES(active_version), "
                    "last_evaluated_label_count=VALUES(last_evaluated_label_count), "
                    "retrain_threshold=VALUES(retrain_threshold), last_checked_at=VALUES(last_checked_at), "
                    "last_training_started_at=VALUES(last_training_started_at), "
                    "last_training_finished_at=VALUES(last_training_finished_at), "
                    "last_status=VALUES(last_status), last_reason=VALUES(last_reason), "
                    "last_error=VALUES(last_error), updated_at=VALUES(updated_at)",
                    (
                        STATE_KEY,
                        state.get("activeVersion"),
                        state.get("lastEvaluatedLabelCount"),
                        state.get("threshold"),
                        _parse_dt(state.get("lastCheckedAt")) or _now(),
                        _parse_dt(state.get("lastTrainingStartedAt")),
                        _parse_dt(state.get("lastTrainingFinishedAt")),
                        state.get("status"),
                        state.get("lastReason"),
                        state.get("lastError"),
                        _now(),
                    ),
                )
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not persist retraining state: %s", exc)


def load_history(limit: int = 50) -> list[dict]:
    """Return persisted version history, newest first."""
    if not ensure_schema():
        return []
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT version, status, trained_at, created_at, dataset_type, data_source, "
                    "example_count, training_records, test_records, evaluated_label_count, "
                    "new_labels_since_previous, dataset_fingerprint, evaluation_dataset_kind, "
                    "evaluation_fingerprint, human_adjudicated, vectorizer_version, "
                    "sentiment_classifier_version, category_classifier_version, sentiment_accuracy, "
                    "sentiment_macro_precision, sentiment_macro_recall, sentiment_macro_f1, "
                    "category_accuracy, category_macro_precision, category_macro_recall, category_macro_f1, "
                    "promoted, promotion_reason, previous_champion_version, training_duration_ms, artifact_dir "
                    "FROM ml_model_versions ORDER BY created_at DESC LIMIT %s",
                    (max(1, min(500, int(limit))),),
                )
                rows = cursor.fetchall()
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not load model history: %s", exc)
        return []

    history = []
    for row in rows:
        history.append(
            {
                "version": row["version"],
                "status": row["status"],
                "trainedAt": _iso(row.get("trained_at")),
                "createdAt": _iso(row.get("created_at")),
                "datasetType": row.get("dataset_type"),
                "dataSource": row.get("data_source"),
                "exampleCount": row.get("example_count"),
                "trainingRecords": row.get("training_records"),
                "testRecords": row.get("test_records"),
                "evaluatedLabelCount": row.get("evaluated_label_count"),
                "newLabelsSincePrevious": row.get("new_labels_since_previous"),
                "datasetFingerprint": row.get("dataset_fingerprint"),
                "evaluationDatasetKind": row.get("evaluation_dataset_kind"),
                "evaluationFingerprint": row.get("evaluation_fingerprint"),
                "humanAdjudicated": bool(row.get("human_adjudicated")),
                "vectorizerVersion": row.get("vectorizer_version"),
                "sentimentClassifierVersion": row.get("sentiment_classifier_version"),
                "categoryClassifierVersion": row.get("category_classifier_version"),
                "sentimentAccuracy": row.get("sentiment_accuracy"),
                "sentimentMacroPrecision": row.get("sentiment_macro_precision"),
                "sentimentMacroRecall": row.get("sentiment_macro_recall"),
                "sentimentMacroF1": row.get("sentiment_macro_f1"),
                "categoryAccuracy": row.get("category_accuracy"),
                "categoryMacroPrecision": row.get("category_macro_precision"),
                "categoryMacroRecall": row.get("category_macro_recall"),
                "categoryMacroF1": row.get("category_macro_f1"),
                "promoted": bool(row.get("promoted")),
                "promotionReason": row.get("promotion_reason"),
                "previousChampionVersion": row.get("previous_champion_version"),
                "trainingDurationMs": row.get("training_duration_ms"),
                "artifactDir": row.get("artifact_dir"),
            }
        )
    return history


def load_state() -> dict | None:
    if not ensure_schema():
        return None
    try:
        connection = _connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT * FROM ml_retraining_state WHERE state_key=%s", (STATE_KEY,))
                row = cursor.fetchone()
        finally:
            connection.close()
    except Exception as exc:
        log.warning("Could not load retraining state: %s", exc)
        return None
    if not row:
        return None
    return {
        "activeVersion": row.get("active_version"),
        "lastEvaluatedLabelCount": row.get("last_evaluated_label_count"),
        "threshold": row.get("retrain_threshold"),
        "lastCheckedAt": _iso(row.get("last_checked_at")),
        "lastTrainingStartedAt": _iso(row.get("last_training_started_at")),
        "lastTrainingFinishedAt": _iso(row.get("last_training_finished_at")),
        "status": row.get("last_status"),
        "lastReason": row.get("last_reason"),
        "lastError": row.get("last_error"),
    }
