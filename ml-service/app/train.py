"""Training, versioning and gated promotion for the FeedbackIQ ML models.

Two linear models are trained on labelled feedback text:

* sentiment  - TF-IDF (word 1-2 grams) + Logistic Regression
* category   - TF-IDF (word 1-2 grams) + Logistic Regression

Training data source
--------------------
MySQL is the source of truth. Only **teacher labels** are eligible: feedback rows
whose ``analysis_provider`` is ``GEMINI`` or ``VERTEX_AI``. Local-model
predictions are never used as training labels, to avoid self-training.

Champion / challenger
---------------------
The champion is the active model loaded by the prediction endpoint. A scheduled
retrain fits a challenger in memory and persists it under
``models/versions/<version>/``. The champion keeps serving predictions for the
whole run. The challenger is only promoted after:

* it passes artifact round-trip and prediction smoke tests,
* it meets configurable minimum quality thresholds,
* it does not regress sentiment or category macro-F1 beyond configured limits,
* important minority classes do not degrade beyond the guardrail,
* the comparison uses the same frozen evaluation set for both models.

A rejected challenger is recorded with its metrics and rejection reason and the
champion is left untouched. Every attempt is persisted to MySQL (best-effort) and
to ``models/registry.json``.

Retraining trigger
------------------
The scheduler checks whether at least ``ML_RETRAIN_THRESHOLD`` (default 200)
genuinely new teacher labels have arrived since the last evaluation. Duplicate
rows are removed before counting, and records are only counted once. No training
runs unless the threshold is met, unless an explicit manual retrain is requested.

Run directly:

    python -m app.train
"""

from __future__ import annotations

import io
import json
import os
import threading
import time
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pymysql
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from app import duckdb_store
from app import evaluation
from app import model_store
from app import registry as model_registry
from app.dataset import Example, all_examples as load_synthetic_examples
from app.labels import ALLOWED_CATEGORIES, ALLOWED_SENTIMENTS

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_DIR = BASE_DIR / "models"
MODEL_PATH = MODEL_DIR / "sentiment_model.joblib"
CATEGORY_MODEL_PATH = MODEL_DIR / "category_model.joblib"
METRICS_PATH = MODEL_DIR / "metrics.json"

MODEL_NAME = "tfidf-logistic-regression"
VECTORIZER_VERSION = "tfidf-word12-sublinear-v1"
SENTIMENT_CLASSIFIER_VERSION = "logreg-balanced-v1"
CATEGORY_CLASSIFIER_VERSION = "logreg-balanced-v1"

RANDOM_STATE = 42
REAL_MIN_TRAIN_SAMPLES = 30
REAL_DATASET_TYPE = "REAL"
SYNTHETIC_DATASET_TYPE = "SYNTHETIC"

DEFAULT_RETRAIN_THRESHOLD = 200
DEFAULT_MIN_DATASET_SIZE = 200
DEFAULT_CHECK_MINUTES = 10

_train_lock = threading.RLock()


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
def _env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def _env_first(name: str, legacy: str | None, default: str) -> str:
    value = os.getenv(name)
    if value is not None and value.strip() != "":
        return value
    if legacy:
        legacy_value = os.getenv(legacy)
        if legacy_value is not None and legacy_value.strip() != "":
            return legacy_value
    return default


def retrain_enabled() -> bool:
    raw = _env_first("ML_RETRAIN_ENABLED", "FEEDBACKIQ_RETRAIN_ENABLED", "true")
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def retrain_threshold() -> int:
    return max(1, _env_int("ML_RETRAIN_THRESHOLD", 0) or _env_int("FEEDBACKIQ_RETRAIN_THRESHOLD", DEFAULT_RETRAIN_THRESHOLD))


def retrain_min_dataset_size() -> int:
    return max(REAL_MIN_TRAIN_SAMPLES, _env_int("ML_RETRAIN_MIN_DATASET_SIZE", DEFAULT_MIN_DATASET_SIZE))


def retrain_check_interval_seconds() -> int:
    minutes = _env_int("ML_RETRAIN_SCHEDULE_CHECK_MINUTES", DEFAULT_CHECK_MINUTES)
    legacy = _env_int("FEEDBACKIQ_RETRAIN_CHECK_INTERVAL_SECONDS", 0)
    if legacy:
        return max(30, legacy)
    return max(30, minutes * 60)


def require_human_adjudicated_test() -> bool:
    return _env_bool("ML_REQUIRE_HUMAN_ADJUDICATED_TEST", False)


def _guardrail_classes() -> tuple[str, ...]:
    raw = os.getenv("ML_GUARDRAIL_CLASSES", "AUTHENTICATION,CUSTOMER_SUPPORT,PAYMENT,SECURITY")
    return tuple(item.strip().upper() for item in raw.split(",") if item.strip())


def promotion_rule() -> dict:
    return {
        "primaryMetric": "sentimentMacroF1",
        "guardrailMetric": "categoryMacroF1",
        "minSentimentMacroF1": _env_float("ML_MIN_SENTIMENT_MACRO_F1", 0.45),
        "minCategoryMacroF1": _env_float("ML_MIN_CATEGORY_MACRO_F1", 0.30),
        "minSentimentAccuracy": _env_float("ML_MIN_SENTIMENT_ACCURACY", 0.55),
        "minCategoryAccuracy": _env_float("ML_MIN_CATEGORY_ACCURACY", 0.45),
        "maxSentimentF1Drop": _env_float("ML_MAX_SENTIMENT_F1_DROP", 0.01),
        "maxCategoryF1Drop": _env_float("ML_MAX_CATEGORY_F1_DROP", 0.02),
        "minImprovement": _env_float("ML_MIN_IMPROVEMENT", 0.002),
        "guardrailClasses": list(_guardrail_classes()),
        "maxClassF1Drop": _env_float("ML_MAX_CLASS_F1_DROP", 0.10),
        "guardrailMinSupport": _env_int("ML_GUARDRAIL_MIN_SUPPORT", 5),
        "maxDomainF1Drop": _env_float("ML_EXTERNAL_MAX_DOMAIN_F1_DROP", 0.03),
        "externalPrimaryMetric": "externalSentimentMacroF1",
        "retrainThreshold": retrain_threshold(),
        "requireHumanAdjudicatedTest": require_human_adjudicated_test(),
    }


# ---------------------------------------------------------------------------
# Training data
# ---------------------------------------------------------------------------
def _build_pipeline() -> Pipeline:
    return Pipeline(
        steps=[
            (
                "tfidf",
                TfidfVectorizer(
                    lowercase=True,
                    ngram_range=(1, 2),
                    min_df=1,
                    sublinear_tf=True,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    max_iter=2000,
                    random_state=RANDOM_STATE,
                    class_weight="balanced",
                ),
            ),
        ]
    )


def _examples_from_rows(rows) -> list[Example]:
    """Validate and deduplicate labelled rows from any SQL source.

    Duplicate ``(text, sentiment, category)`` triples are counted once, so a
    duplicated import cannot inflate the retraining threshold.
    """
    examples: list[Example] = []
    seen: set[tuple[str, str, str]] = set()
    for row in rows:
        if isinstance(row, dict):
            text, sentiment, category = row["text"], row["sentiment"], row["category"]
        else:
            text, sentiment, category = row[0], row[1], row[2]
        sentiment_label = str(sentiment)
        category_label = str(category)
        text_label = str(text).strip() if text is not None else ""
        if (
            sentiment_label in ALLOWED_SENTIMENTS
            and category_label in ALLOWED_CATEGORIES
            and text_label
        ):
            key = (text_label, sentiment_label, category_label)
            if key not in seen:
                seen.add(key)
                examples.append(
                    Example(text=text_label, sentiment=sentiment_label, category=category_label)
                )
    return examples


def real_examples_from_mysql() -> list[Example]:
    """Load genuine teacher-labelled feedback directly from MySQL."""
    connection = pymysql.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER", "feedbackiq"),
        password=os.getenv("MYSQL_PASSWORD", "feedbackiq"),
        database=os.getenv("MYSQL_DATABASE", "feedbackiq"),
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=10,
        read_timeout=30,
    )
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT cleaned_text AS text, sentiment, category
                FROM feedback
                WHERE cleaned_text IS NOT NULL
                  AND TRIM(cleaned_text) <> ''
                  AND sentiment IS NOT NULL
                  AND category IS NOT NULL
                  AND analysis_provider IN ('GEMINI', 'VERTEX_AI')
                """
            )
            return _examples_from_rows(cursor.fetchall())
    finally:
        connection.close()


def real_examples_from_store() -> list[Example]:
    """Load genuine teacher-labelled feedback from the DuckDB analytics store."""
    con = duckdb_store.get_connection()
    rows = con.execute(
        """
        SELECT text, sentiment, category
        FROM feedback_events
        WHERE text IS NOT NULL
          AND sentiment IS NOT NULL
          AND category IS NOT NULL
          AND analysis_provider IN ('GEMINI', 'VERTEX_AI')
        """
    ).fetchall()
    return _examples_from_rows(rows)


def _load_real_examples() -> tuple[list[Example], str, list[str]]:
    """Return (examples, source, warnings) preferring MySQL, then DuckDB."""
    warnings: list[str] = []
    try:
        examples = real_examples_from_mysql()
        if len(examples) >= REAL_MIN_TRAIN_SAMPLES:
            return examples, "mysql.feedback", warnings
        warnings.append(
            f"MySQL returned {len(examples)} labelled rows (< {REAL_MIN_TRAIN_SAMPLES})."
        )
    except Exception as exc:
        warnings.append(f"MySQL label source unavailable: {exc}")
    try:
        examples = real_examples_from_store()
        if len(examples) >= REAL_MIN_TRAIN_SAMPLES:
            return examples, "duckdb.feedback_events", warnings
        warnings.append(
            f"DuckDB returned {len(examples)} labelled rows (< {REAL_MIN_TRAIN_SAMPLES})."
        )
    except Exception as exc:
        warnings.append(f"DuckDB label source unavailable: {exc}")
    return [], "none", warnings


def eligible_label_count() -> int | None:
    """Count distinct teacher-labelled reviews currently eligible for training."""
    try:
        return len(real_examples_from_mysql())
    except Exception:
        pass
    try:
        return len(real_examples_from_store())
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Candidate training
# ---------------------------------------------------------------------------
@dataclass
class TrainingResult:
    sentiment_model: Pipeline
    category_model: Pipeline
    metrics: dict
    evaluation: evaluation.EvalDataset
    train_size: int


def _fit_models(train_examples: list[Example]) -> tuple[Pipeline, Pipeline]:
    if not train_examples:
        raise ValueError("No training examples are available after the frozen split.")
    texts = [example.text for example in train_examples]
    sentiments = [example.sentiment for example in train_examples]
    categories = [example.category for example in train_examples]
    if len(set(sentiments)) < 2:
        raise ValueError("Training data must contain at least two sentiment classes.")
    if len(set(categories)) < 2:
        raise ValueError("Training data must contain at least two category classes.")

    sentiment_model = _build_pipeline()
    sentiment_model.fit(texts, sentiments)
    category_model = _build_pipeline()
    category_model.fit(texts, categories)
    return sentiment_model, category_model


def _assemble_metrics(
    *,
    sentiment_model: Pipeline,
    category_model: Pipeline,
    train_examples: list[Example],
    eval_set: evaluation.EvalDataset,
    all_examples: list[Example],
    data_source: str,
    warnings: list[str],
    dataset_type: str,
    real_used: bool,
) -> dict:
    scores = evaluation.evaluate_models(sentiment_model, category_model, eval_set.examples)
    sentiment_counts = Counter(example.sentiment for example in all_examples)
    category_counts = Counter(example.category for example in all_examples)
    human = eval_set.human_adjudicated

    if real_used and human:
        label_source = (
            "Human-adjudicated test labels plus LLM teacher analyses (GEMINI/VERTEX_AI) "
            "for training. Local-model predictions are excluded."
        )
    elif real_used:
        label_source = (
            "LLM teacher analyses (GEMINI/VERTEX_AI) persisted in "
            "feedback.sentiment / feedback.category; local-model predictions are excluded. "
            "Evaluation labels are LLM-generated, not human-adjudicated."
        )
    else:
        label_source = "synthetic labels written by the project authors"

    notes = [
        "Metrics are computed on a frozen evaluation set; the training split excludes every evaluation record.",
        "Evaluation set: " + ("human-adjudicated." if human else "Gemini teacher-label holdout (not human-adjudicated)."),
        "Only LLM teacher labels (GEMINI/VERTEX_AI) are used for training; local-model predictions are excluded.",
        "Sentiment macro-F1 is the primary promotion metric; category macro-F1 is a guardrail.",
        "The sentiment model predicts POSITIVE, NEUTRAL or NEGATIVE from TF-IDF word 1-2 gram features.",
        "A second TF-IDF + Logistic Regression model predicts the feedback category for display only.",
    ]
    if not real_used:
        notes = [
            "Metrics are computed on a synthetic holdout split with a fixed random seed.",
            "Training data is synthetic and written by the project authors. It is not real customer data.",
            "Synthetic metrics are for development only and never authorise automatic promotion.",
            "The sentiment model predicts POSITIVE, NEUTRAL or NEGATIVE from TF-IDF word 1-2 gram features.",
        ] + warnings

    metrics = {
        "available": True,
        "model": MODEL_NAME,
        "dataset": "real-labelled-feedback" if real_used else "synthetic-labelled-feedback",
        "datasetType": dataset_type,
        "realDataUsed": real_used,
        "sufficientData": real_used,
        "dataSource": data_source,
        "labelSource": label_source,
        "exampleCount": len(all_examples),
        "trainSize": len(train_examples),
        "testSize": len(eval_set.examples),
        "labelCounts": {
            "sentiment": dict(sorted(sentiment_counts.items())),
            "category": dict(sorted(category_counts.items())),
        },
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "evaluationDataset": eval_set.to_dict(),
        "datasetFingerprint": evaluation.fingerprint(all_examples),
        "trainingDatasetFingerprint": evaluation.fingerprint(train_examples),
        "vectorizerVersion": VECTORIZER_VERSION,
        "sentimentClassifierVersion": SENTIMENT_CLASSIFIER_VERSION,
        "categoryClassifierVersion": CATEGORY_CLASSIFIER_VERSION,
        "warnings": warnings,
        "notes": notes,
        **scores,
    }
    return metrics


def _build_candidate(examples: list[Example] | None = None) -> TrainingResult:
    """Train a challenger in memory without touching the active artifacts."""
    warnings: list[str] = []
    if examples is not None:
        labelled = examples
        data_source = "provided"
    else:
        labelled, data_source, warnings = _load_real_examples()

    real_used = len(labelled) >= REAL_MIN_TRAIN_SAMPLES
    if real_used:
        train_examples, eval_set, split_warnings = evaluation.build_training_split(labelled)
        warnings = warnings + split_warnings
        all_examples = labelled
        dataset_type = REAL_DATASET_TYPE
    else:
        synthetic = load_synthetic_examples()
        train_examples, eval_set = evaluation.build_synthetic_split(synthetic)
        all_examples = synthetic
        dataset_type = SYNTHETIC_DATASET_TYPE
        data_source = "app.dataset"

    sentiment_model, category_model = _fit_models(train_examples)
    metrics = _assemble_metrics(
        sentiment_model=sentiment_model,
        category_model=category_model,
        train_examples=train_examples,
        eval_set=eval_set,
        all_examples=all_examples,
        data_source=data_source,
        warnings=warnings,
        dataset_type=dataset_type,
        real_used=real_used,
    )
    return TrainingResult(
        sentiment_model=sentiment_model,
        category_model=category_model,
        metrics=metrics,
        evaluation=eval_set,
        train_size=len(train_examples),
    )


# ---------------------------------------------------------------------------
# Artifacts and validation
# ---------------------------------------------------------------------------
SMOKE_TEXTS = [
    "The app crashes every time I try to log in.",
    "I love the new dashboard, it is fast and easy to use.",
    "How do I change the workspace owner?",
]


def _validate_artifacts(sentiment_model, category_model) -> tuple[bool, str]:
    """Round-trip both models through joblib and run prediction smoke tests."""
    try:
        sentiment_buffer = io.BytesIO()
        joblib.dump(sentiment_model, sentiment_buffer)
        sentiment_buffer.seek(0)
        loaded_sentiment = joblib.load(sentiment_buffer)

        category_buffer = io.BytesIO()
        joblib.dump(category_model, category_buffer)
        category_buffer.seek(0)
        loaded_category = joblib.load(category_buffer)

        sentiment_predictions = list(loaded_sentiment.predict(SMOKE_TEXTS))
        category_predictions = list(loaded_category.predict(SMOKE_TEXTS))
        if len(sentiment_predictions) != len(SMOKE_TEXTS) or len(category_predictions) != len(SMOKE_TEXTS):
            return False, "models returned an unexpected number of predictions"
        if any(str(value) not in ALLOWED_SENTIMENTS for value in sentiment_predictions):
            return False, "sentiment model returned an unsupported label"
        if any(str(value) not in ALLOWED_CATEGORIES for value in category_predictions):
            return False, "category model returned an unsupported label"
        return True, ""
    except Exception as exc:
        return False, str(exc)


def _atomic_dump(value, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    joblib.dump(value, temporary)
    os.replace(temporary, path)


def _atomic_write_text(text: str, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(text, encoding="utf-8")
    os.replace(temporary, path)


def _persist_version(version: str, result: TrainingResult, metrics: dict) -> Path:
    """Persist an immutable challenger copy under ``models/versions/<version>``."""
    directory = model_registry.version_dir(version)
    directory.mkdir(parents=True, exist_ok=True)
    _atomic_write_text(json.dumps(metrics, indent=2), directory / "metrics.json")
    _atomic_dump(result.sentiment_model, directory / "sentiment_model.joblib")
    _atomic_dump(result.category_model, directory / "category_model.joblib")
    return directory


def _refresh_flat_alias(sentiment_model, category_model, metrics: dict) -> None:
    """Best-effort compatibility copies of the active model in the flat paths."""
    try:
        _atomic_dump(sentiment_model, MODEL_PATH)
        _atomic_dump(category_model, CATEGORY_MODEL_PATH)
        _atomic_write_text(json.dumps(metrics, indent=2), METRICS_PATH)
    except Exception:
        # The versioned artifacts and registry pointer remain authoritative.
        pass


def active_model_paths() -> tuple[Path, Path] | None:
    registry = model_registry.load_registry()
    entry = model_registry.active_entry(registry)
    if entry:
        directory = model_registry.version_dir(entry["version"])
        sentiment_path = directory / "sentiment_model.joblib"
        category_path = directory / "category_model.joblib"
        if sentiment_path.exists() and category_path.exists():
            return sentiment_path, category_path
    if MODEL_PATH.exists() and CATEGORY_MODEL_PATH.exists():
        return MODEL_PATH, CATEGORY_MODEL_PATH
    return None


def load_active_models():
    paths = active_model_paths()
    if not paths:
        return None
    try:
        return joblib.load(paths[0]), joblib.load(paths[1])
    except Exception:
        return None


def active_metrics() -> dict:
    registry = model_registry.load_registry()
    entry = model_registry.active_entry(registry)
    if entry:
        path = model_registry.version_dir(entry["version"]) / "metrics.json"
        if path.exists():
            try:
                metrics = json.loads(path.read_text(encoding="utf-8"))
                metrics["version"] = entry["version"]
                return metrics
            except (OSError, json.JSONDecodeError):
                pass
    if METRICS_PATH.exists():
        try:
            return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            pass
    return {"available": False, "notes": ["No active model metrics are available."]}


# ---------------------------------------------------------------------------
# Promotion decision
# ---------------------------------------------------------------------------
def _class_metric(metrics: dict, label: str) -> dict | None:
    for row in metrics.get("perClass") or []:
        if row.get("label") == label:
            return row
    return None


def _passes_minimum_quality(candidate: dict, rule: dict) -> tuple[bool, str]:
    sentiment_f1 = float(candidate.get("macroF1") or 0.0)
    category_f1 = float((candidate.get("categoryModel") or {}).get("macroF1") or 0.0)
    sentiment_accuracy = float(candidate.get("accuracy") or 0.0)
    category_accuracy = float((candidate.get("categoryModel") or {}).get("accuracy") or 0.0)

    if sentiment_f1 < rule["minSentimentMacroF1"]:
        return False, (
            f"Challenger sentiment macro-F1 {sentiment_f1:.4f} is below the minimum "
            f"{rule['minSentimentMacroF1']:.4f}."
        )
    if category_f1 < rule["minCategoryMacroF1"]:
        return False, (
            f"Challenger category macro-F1 {category_f1:.4f} is below the minimum "
            f"{rule['minCategoryMacroF1']:.4f}."
        )
    if sentiment_accuracy < rule["minSentimentAccuracy"]:
        return False, (
            f"Challenger sentiment accuracy {sentiment_accuracy:.4f} is below the minimum "
            f"{rule['minSentimentAccuracy']:.4f}."
        )
    if category_accuracy < rule["minCategoryAccuracy"]:
        return False, (
            f"Challenger category accuracy {category_accuracy:.4f} is below the minimum "
            f"{rule['minCategoryAccuracy']:.4f}."
        )
    return True, ""


def _promotion_decision(
    candidate: dict,
    champion: dict | None,
    active_entry: dict | None,
    force: bool,
    rule: dict,
) -> dict:
    candidate_sentiment = float(candidate.get("macroF1") or 0.0)
    candidate_category = float((candidate.get("categoryModel") or {}).get("macroF1") or 0.0)
    eval_dataset = candidate.get("evaluationDataset") or {}

    decision = {
        "promoted": False,
        "reason": "",
        "previousVersion": active_entry.get("version") if active_entry else None,
        "candidateSentimentMacroF1": round(candidate_sentiment, 4),
        "candidateCategoryMacroF1": round(candidate_category, 4),
        "activeSentimentMacroF1": None,
        "activeCategoryMacroF1": None,
        "sentimentMacroF1Delta": None,
        "categoryMacroF1Delta": None,
        "minimumQualityPassed": None,
        "evaluationDatasetKind": eval_dataset.get("kind"),
        "humanAdjudicated": bool(eval_dataset.get("humanAdjudicated")),
    }

    if force:
        decision.update(
            promoted=True,
            reason="Manual retrain forced promotion. The challenger passed artifact and prediction smoke tests.",
        )
        return decision

    if eval_dataset.get("promotionBlocked"):
        decision["reason"] = (
            "Promotion blocked: "
            + (eval_dataset.get("blockReason") or "no reliable frozen evaluation set is available.")
        )
        return decision

    if rule.get("requireHumanAdjudicatedTest") and not eval_dataset.get("humanAdjudicated"):
        decision["reason"] = (
            "Promotion blocked pending a human-adjudicated test set "
            "(ML_REQUIRE_HUMAN_ADJUDICATED_TEST=true). The current evaluation labels are "
            "Gemini teacher labels, not human-adjudicated."
        )
        return decision

    quality_ok, quality_reason = _passes_minimum_quality(candidate, rule)
    decision["minimumQualityPassed"] = quality_ok
    if not quality_ok:
        decision["reason"] = quality_reason
        return decision

    # The bootstrapped champion predates the frozen holdout, so its old metrics
    # are not comparable. Establish a new baseline with this challenger.
    if active_entry is None or not active_entry.get("holdoutAligned"):
        decision.update(
            promoted=True,
            reason=(
                "Baseline re-established: this is the first challenger evaluated on the frozen "
                "holdout. The previous champion predates the frozen split and is not directly "
                f"comparable. Candidate sentiment macro-F1 {candidate_sentiment:.4f}, "
                f"category macro-F1 {candidate_category:.4f}."
            ),
        )
        return decision

    if champion is None:
        decision["reason"] = (
            "Promotion blocked: the active champion could not be loaded and evaluated on the "
            "same frozen test set."
        )
        return decision

    champion_sentiment = float(champion.get("macroF1") or 0.0)
    champion_category = float((champion.get("categoryModel") or {}).get("macroF1") or 0.0)
    sentiment_delta = round(candidate_sentiment - champion_sentiment, 4)
    category_delta = round(candidate_category - champion_category, 4)
    decision.update(
        activeSentimentMacroF1=round(champion_sentiment, 4),
        activeCategoryMacroF1=round(champion_category, 4),
        sentimentMacroF1Delta=sentiment_delta,
        categoryMacroF1Delta=category_delta,
    )

    if sentiment_delta < -rule["maxSentimentF1Drop"]:
        decision["reason"] = (
            f"Rejected: sentiment macro-F1 regressed {champion_sentiment:.4f} -> "
            f"{candidate_sentiment:.4f} (delta {sentiment_delta:+.4f}), beyond the allowed "
            f"drop of {rule['maxSentimentF1Drop']:.3f}."
        )
        return decision
    if category_delta < -rule["maxCategoryF1Drop"]:
        decision["reason"] = (
            f"Rejected: category macro-F1 regressed {champion_category:.4f} -> "
            f"{candidate_category:.4f} (delta {category_delta:+.4f}), beyond the allowed "
            f"drop of {rule['maxCategoryF1Drop']:.3f}."
        )
        return decision
    if sentiment_delta < rule["minImprovement"] and category_delta < rule["minImprovement"]:
        decision["reason"] = (
            f"Rejected: no material improvement. Sentiment macro-F1 delta {sentiment_delta:+.4f}, "
            f"category macro-F1 delta {category_delta:+.4f}; at least one must improve by "
            f"{rule['minImprovement']:.3f}."
        )
        return decision

    for label in rule["guardrailClasses"]:
        champion_class = _class_metric(champion, label)
        candidate_class = _class_metric(candidate, label)
        if not champion_class or not candidate_class:
            continue
        if int(champion_class.get("support") or 0) < rule["guardrailMinSupport"]:
            continue
        drop = round(float(champion_class.get("f1") or 0.0) - float(candidate_class.get("f1") or 0.0), 4)
        if drop > rule["maxClassF1Drop"]:
            decision["reason"] = (
                f"Rejected: minority class {label} F1 dropped {drop:+.4f} on the frozen test set "
                f"(champion {champion_class.get('f1'):.4f}, challenger "
                f"{candidate_class.get('f1'):.4f}), beyond the allowed drop of "
                f"{rule['maxClassF1Drop']:.3f}."
            )
            return decision

    decision.update(
        promoted=True,
        reason=(
            f"Promoted: sentiment macro-F1 {champion_sentiment:.4f} -> {candidate_sentiment:.4f} "
            f"(delta {sentiment_delta:+.4f}); category macro-F1 {champion_category:.4f} -> "
            f"{candidate_category:.4f} (delta {category_delta:+.4f}) on the same frozen test set."
        ),
    )
    return decision


# ---------------------------------------------------------------------------
# Registry and promotion
# ---------------------------------------------------------------------------
def evaluate_champion(eval_set: evaluation.EvalDataset) -> dict | None:
    models = load_active_models()
    if models is None:
        return None
    try:
        return evaluation.evaluate_models(models[0], models[1], eval_set.examples)
    except Exception:
        return None


def _version_entry(result: TrainingResult, version: str, status: str, decision: dict,
                   evaluated_label_count: int, new_labels: int, duration_ms: int,
                   metrics: dict) -> dict:
    eval_dataset = metrics.get("evaluationDataset") or {}
    return {
        "version": version,
        "status": status,
        "trainedAt": metrics.get("trainedAt"),
        "createdAt": model_registry.now_iso(),
        "datasetType": metrics.get("datasetType"),
        "dataSource": metrics.get("dataSource"),
        "exampleCount": metrics.get("exampleCount"),
        "trainingRecords": metrics.get("trainSize"),
        "testRecords": metrics.get("testSize"),
        "evaluatedLabelCount": evaluated_label_count,
        "newLabelsSincePrevious": new_labels,
        "datasetFingerprint": metrics.get("datasetFingerprint"),
        "trainingDatasetFingerprint": metrics.get("trainingDatasetFingerprint"),
        "evaluationDataset": eval_dataset,
        "holdoutAligned": not bool(eval_dataset.get("promotionBlocked")),
        "vectorizerVersion": metrics.get("vectorizerVersion"),
        "sentimentClassifierVersion": metrics.get("sentimentClassifierVersion"),
        "categoryClassifierVersion": metrics.get("categoryClassifierVersion"),
        "sentimentAccuracy": metrics.get("accuracy"),
        "sentimentMacroPrecision": metrics.get("macroPrecision"),
        "sentimentMacroRecall": metrics.get("macroRecall"),
        "sentimentMacroF1": metrics.get("macroF1"),
        "categoryAccuracy": (metrics.get("categoryModel") or {}).get("accuracy"),
        "categoryMacroPrecision": (metrics.get("categoryModel") or {}).get("macroPrecision"),
        "categoryMacroRecall": (metrics.get("categoryModel") or {}).get("macroRecall"),
        "categoryMacroF1": (metrics.get("categoryModel") or {}).get("macroF1"),
        "externalDataset": metrics.get("externalDataset"),
        "externalEvaluation": metrics.get("externalEvaluation"),
        "domainEvaluation": metrics.get("domainEvaluation"),
        "domainReference": metrics.get("domainReference"),
        "activeVersionAtTraining": metrics.get("activeVersionAtTraining"),
        "trainingMode": (metrics.get("training") or {}).get("mode"),
        "promoted": decision["promoted"],
        "promotion": {
            **decision,
            "decision": "PROMOTED" if decision["promoted"] else "REJECTED",
        },
        "trainingDurationMs": duration_ms,
        "artifactDir": f"versions/{version}",
        "metricsPath": f"versions/{version}/metrics.json",
    }


def _register_candidate(
    result: TrainingResult,
    decision: dict,
    *,
    trigger: str,
    evaluated_label_count: int,
    new_labels: int,
    duration_ms: int,
    update_label_count: bool = True,
) -> dict:
    registry = model_registry.load_registry()
    active_entry = model_registry.active_entry(registry)
    version = model_registry.next_version_id(registry)

    metrics = dict(result.metrics)
    metrics["version"] = version
    metrics["trainingDurationMs"] = duration_ms
    metrics["newLabelsSincePrevious"] = new_labels
    metrics["promotion"] = {
        **decision,
        "decision": "PROMOTED" if decision["promoted"] else "REJECTED",
        "trigger": trigger,
    }
    _persist_version(version, result, metrics)

    entry = _version_entry(
        result,
        version,
        "ACTIVE" if decision["promoted"] else "REJECTED",
        {**decision, "trigger": trigger},
        evaluated_label_count,
        new_labels,
        duration_ms,
        metrics,
    )

    if decision["promoted"]:
        if active_entry is not None and active_entry.get("version") != version:
            active_entry["status"] = "SUPERSEDED"
            active_entry["supersededAt"] = model_registry.now_iso()
            active_entry["supersededBy"] = version
            model_store.update_version_status(active_entry["version"], "SUPERSEDED")
        registry["activeVersion"] = version
        _refresh_flat_alias(result.sentiment_model, result.category_model, metrics)

    registry["versions"].append(entry)
    # External-dataset runs must not move the teacher-label retrain counter, or
    # the scheduler would think the newly evaluated teacher labels were already
    # consumed and skip a legitimate retrain.
    if update_label_count:
        registry["lastEvaluatedLabelCount"] = int(evaluated_label_count)
    model_registry.save_registry(registry)
    model_store.record_version(
        entry,
        metrics,
        new_labels=new_labels,
        training_duration_ms=duration_ms,
    )

    return {
        "promoted": decision["promoted"],
        "version": version,
        "activeVersion": registry.get("activeVersion"),
        "decision": decision,
        "metrics": metrics,
        "registry": registry,
        "entry": entry,
    }


def _persist_state(registry: dict, status: str, reason: str | None, error: str | None,
                   started_ms: int | None, finished_ms: int | None) -> None:
    try:
        model_store.persist_state(
            {
                "activeVersion": registry.get("activeVersion"),
                "lastEvaluatedLabelCount": registry.get("lastEvaluatedLabelCount"),
                "threshold": retrain_threshold(),
                "lastCheckedAt": model_registry.now_iso(),
                "lastTrainingStartedAt": (
                    datetime.fromtimestamp(started_ms / 1000, tz=timezone.utc).isoformat()
                    if started_ms else None
                ),
                "lastTrainingFinishedAt": (
                    datetime.fromtimestamp(finished_ms / 1000, tz=timezone.utc).isoformat()
                    if finished_ms else None
                ),
                "status": status,
                "lastReason": reason,
                "lastError": error,
            }
        )
    except Exception:
        pass


def run_training_cycle(*, trigger: str = "scheduled", force: bool = False,
                       threshold: int | None = None) -> dict:
    """Run one champion/challenger cycle with gating, persistence and recovery-safe state."""
    threshold = int(threshold or retrain_threshold())
    with _train_lock:
        registry = model_registry.load_registry()
        active_entry = model_registry.active_entry(registry)
        previous_version = active_entry.get("version") if active_entry else None
        eligible = eligible_label_count()
        last_evaluated = int(registry.get("lastEvaluatedLabelCount") or 0)

        # If rows were removed or re-imported, never wait for a stale high count.
        if eligible is not None and eligible < last_evaluated:
            last_evaluated = eligible
            registry["lastEvaluatedLabelCount"] = last_evaluated
            model_registry.save_registry(registry)

        new_labels = max(0, (eligible or 0) - last_evaluated)
        base = {
            "triggered": False,
            "eligibleLabels": eligible,
            "lastEvaluatedLabelCount": last_evaluated,
            "newLabels": new_labels,
            "threshold": threshold,
            "nextThreshold": last_evaluated + threshold,
            "activeVersion": registry.get("activeVersion"),
            "previousVersion": previous_version,
        }

        if not force:
            if not retrain_enabled():
                return {**base, "reason": "Automatic retraining is disabled (ML_RETRAIN_ENABLED=false)."}
            if eligible is None:
                return {**base, "reason": "Teacher-label source unavailable; will retry."}
            if eligible < retrain_min_dataset_size():
                return {
                    **base,
                    "reason": (
                        f"{eligible} eligible teacher labels; at least {retrain_min_dataset_size()} "
                        "are required before automatic retraining."
                    ),
                }
            if eligible < last_evaluated + threshold:
                return {
                    **base,
                    "reason": (
                        f"{eligible} eligible teacher labels; "
                        f"{last_evaluated + threshold - eligible} more are needed before retraining."
                    ),
                }

        started_ms = int(time.time() * 1000)
        job_id = model_store.start_job(
            trigger=trigger,
            eligible_labels=eligible or 0,
            threshold=threshold,
            new_labels=new_labels,
            previous_champion_version=previous_version,
        )

        try:
            result = _build_candidate()
            if not result.metrics.get("realDataUsed") and not force:
                raise ValueError(
                    f"Only {result.metrics.get('exampleCount', 0)} eligible teacher labels; "
                    "refusing to retrain on synthetic data automatically."
                )

            smoke_ok, smoke_message = _validate_artifacts(result.sentiment_model, result.category_model)
            if not smoke_ok:
                raise ValueError(f"Challenger failed artifact/prediction smoke test: {smoke_message}")

            champion_metrics = evaluate_champion(result.evaluation)
            decision = _promotion_decision(
                result.metrics,
                champion_metrics,
                active_entry,
                force,
                promotion_rule(),
            )
            finished_ms = int(time.time() * 1000)
            duration_ms = max(0, finished_ms - started_ms)

            outcome = _register_candidate(
                result,
                decision,
                trigger=trigger,
                evaluated_label_count=eligible if eligible is not None else int(result.metrics.get("exampleCount") or 0),
                new_labels=new_labels,
                duration_ms=duration_ms,
            )

            status = "PROMOTED" if outcome["promoted"] else "REJECTED"
            model_store.finish_job(
                job_id,
                status=status,
                candidate_version=outcome["version"],
                promoted=outcome["promoted"],
                reason=decision["reason"],
                error=None,
                duration_ms=duration_ms,
                metrics=outcome["metrics"],
            )
            _persist_state(
                outcome["registry"],
                status,
                decision["reason"],
                None,
                started_ms,
                finished_ms,
            )
            return {
                **base,
                "triggered": True,
                **outcome,
                "championMetrics": champion_metrics,
                "smokeTestPassed": True,
                "durationMs": duration_ms,
                "jobId": job_id,
                "reason": decision["reason"],
            }
        except Exception as exc:
            finished_ms = int(time.time() * 1000)
            duration_ms = max(0, finished_ms - started_ms)
            reason = f"Training failed: {exc}"
            model_store.finish_job(
                job_id,
                status="FAILED",
                candidate_version=None,
                promoted=False,
                reason=reason,
                error=str(exc),
                duration_ms=duration_ms,
                metrics=None,
            )
            _persist_state(registry, "ERROR", reason, str(exc), started_ms, finished_ms)
            return {
                **base,
                "triggered": True,
                "promoted": False,
                "error": str(exc),
                "durationMs": duration_ms,
                "jobId": job_id,
                "reason": reason,
            }


def maybe_retrain(threshold: int | None = None, force: bool = False) -> dict:
    """Compatibility wrapper used by the scheduler and tests."""
    return run_training_cycle(
        trigger="forced" if force else "scheduled",
        force=force,
        threshold=threshold,
    )


def train(examples: list[Example] | None = None) -> dict:
    """Force-train a new version (manual/CLI path) and return its metrics.

    Still runs artifact/smoke validation; only the champion comparison is
    bypassed. A rejected or failed challenger never replaces the champion.
    """
    if examples is not None:
        result = _build_candidate(examples)
        decision = _promotion_decision(
            result.metrics, None, model_registry.active_entry(model_registry.load_registry()),
            True, promotion_rule(),
        )
        outcome = _register_candidate(
            result, decision, trigger="manual",
            evaluated_label_count=len(examples), new_labels=0, duration_ms=0,
        )
        return outcome["metrics"]
    return run_training_cycle(trigger="manual", force=True)["metrics"]


# ---------------------------------------------------------------------------
# Bootstrap, rollback and snapshots
# ---------------------------------------------------------------------------
def bootstrap_registry(metrics: dict, eligible: int | None = None) -> dict:
    """Create a registry entry for model artifacts that predate versioning."""
    with _train_lock:
        registry = model_registry.load_registry()
        if registry.get("versions") and registry.get("activeVersion"):
            return registry

        version = model_registry.next_version_id(registry)
        example_count = int(metrics.get("exampleCount") or 0)
        if metrics.get("datasetType") == REAL_DATASET_TYPE:
            last_evaluated = min(example_count, eligible) if eligible is not None else example_count
        else:
            last_evaluated = 0

        metrics = dict(metrics)
        metrics["version"] = version
        metrics["promotion"] = {
            "promoted": True,
            "decision": "PROMOTED",
            "reason": "Bootstrapped from model artifacts that predate the version registry.",
            "trigger": "bootstrap",
        }
        entry = _version_entry(
            TrainingResult(None, None, metrics, evaluation.EvalDataset([], "LEGACY_RANDOM_SPLIT", False, "legacy", None, False), 0),
            version,
            "ACTIVE",
            {"promoted": True, "reason": "Bootstrapped from existing artifacts.", "previousVersion": None,
             "minimumQualityPassed": None, "evaluationDatasetKind": "LEGACY_RANDOM_SPLIT",
             "humanAdjudicated": False, "candidateSentimentMacroF1": metrics.get("macroF1"),
             "candidateCategoryMacroF1": (metrics.get("categoryModel") or {}).get("macroF1"),
             "activeSentimentMacroF1": None, "activeCategoryMacroF1": None,
             "sentimentMacroF1Delta": None, "categoryMacroF1Delta": None},
            last_evaluated,
            0,
            0,
            metrics,
        )
        entry["holdoutAligned"] = False
        entry["evaluationDataset"] = {
            "kind": "LEGACY_RANDOM_SPLIT",
            "humanAdjudicated": False,
            "promoted": False,
        }
        metrics["evaluationDataset"] = entry["evaluationDataset"]
        registry["activeVersion"] = version
        registry["versions"].append(entry)
        registry["lastEvaluatedLabelCount"] = last_evaluated

        # Freeze the pre-versioning artifacts into the version directory so the
        # original champion remains rollback-able after the first promotion.
        directory = model_registry.version_dir(version)
        directory.mkdir(parents=True, exist_ok=True)
        _atomic_write_text(json.dumps(metrics, indent=2), directory / "metrics.json")
        for source, name in (
            (MODEL_PATH, "sentiment_model.joblib"),
            (CATEGORY_MODEL_PATH, "category_model.joblib"),
        ):
            if source.exists():
                try:
                    _atomic_dump(joblib.load(source), directory / name)
                except Exception:
                    pass

        model_registry.save_registry(registry)
        model_store.record_version(entry, metrics, new_labels=0, training_duration_ms=0)
        _persist_state(registry, "BOOTSTRAP", entry["promotion"]["reason"], None, None, None)
        return registry


def rollback(version: str) -> dict:
    """Atomically restore a previously promoted version as the champion."""
    with _train_lock:
        registry = model_registry.load_registry()
        target = model_registry.find_entry(registry, version)
        if target is None:
            raise ValueError(f"Model version {version} does not exist.")
        if not target.get("promoted") and target.get("status") not in {"ACTIVE", "SUPERSEDED"}:
            raise ValueError(f"Model version {version} was never promoted and cannot be restored.")

        directory = model_registry.version_dir(version)
        sentiment_path = directory / "sentiment_model.joblib"
        category_path = directory / "category_model.joblib"
        if not sentiment_path.exists() or not category_path.exists():
            raise ValueError(f"Model version {version} has no loadable artifacts.")

        try:
            sentiment_model = joblib.load(sentiment_path)
            category_model = joblib.load(category_path)
        except Exception as exc:
            raise ValueError(f"Model version {version} could not be loaded: {exc}") from exc

        smoke_ok, message = _validate_artifacts(sentiment_model, category_model)
        if not smoke_ok:
            raise ValueError(f"Model version {version} failed the smoke test: {message}")

        current = model_registry.active_entry(registry)
        if current is not None and current.get("version") != version:
            current["status"] = "SUPERSEDED"
            current["supersededAt"] = model_registry.now_iso()
            current["supersededBy"] = version
            model_store.update_version_status(current["version"], "SUPERSEDED")

        target["status"] = "ACTIVE"
        target.pop("supersededAt", None)
        target.pop("supersededBy", None)
        registry["activeVersion"] = version
        model_registry.save_registry(registry)

        metrics = active_metrics()
        _refresh_flat_alias(sentiment_model, category_model, metrics)
        model_store.update_version_status(version, "ACTIVE")
        _persist_state(registry, "ROLLED_BACK", f"Rolled back to {version}.", None, None, None)
        return {
            "version": version,
            "activeVersion": registry.get("activeVersion"),
            "metrics": metrics,
            "registry": registry,
        }


def registry_snapshot() -> dict:
    """Return the registry plus derived retraining counters for the API/UI."""
    registry = model_registry.load_registry()
    threshold = retrain_threshold()
    last_evaluated = int(registry.get("lastEvaluatedLabelCount") or 0)
    eligible = eligible_label_count()
    if eligible is not None and eligible < last_evaluated:
        last_evaluated = eligible
    next_threshold = last_evaluated + threshold
    return {
        **registry,
        "activeEntry": model_registry.active_entry(registry),
        "retrainEnabled": retrain_enabled(),
        "checkIntervalSeconds": retrain_check_interval_seconds(),
        "retrainThreshold": threshold,
        "minDatasetSize": retrain_min_dataset_size(),
        "eligibleLabels": eligible,
        "nextThreshold": next_threshold,
        "labelsUntilRetrain": None if eligible is None else max(0, next_threshold - eligible),
        "requireHumanAdjudicatedTest": require_human_adjudicated_test(),
        "promotionRule": promotion_rule(),
    }


def history(limit: int = 50) -> list[dict]:
    """Return persisted history from MySQL, falling back to the registry file."""
    stored = model_store.load_history(limit)
    if stored:
        return stored
    registry = model_registry.load_registry()
    return list(reversed(registry.get("versions", [])))[:limit]


def ensure_trained(force: bool = False) -> dict:
    """Load or create the active model, bootstrapping the registry on first use."""
    paths = active_model_paths()
    if force or paths is None:
        return train()
    metrics = active_metrics()
    if not metrics.get("available"):
        return train()
    registry = model_registry.load_registry()
    if not registry.get("versions") or not registry.get("activeVersion"):
        try:
            eligible = eligible_label_count()
        except Exception:
            eligible = None
        bootstrap_registry(metrics, eligible)
    return metrics


if __name__ == "__main__":
    result = train()
    print(json.dumps(result, indent=2))
    print(f"Saved model artifacts to {MODEL_DIR}")
