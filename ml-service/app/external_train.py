"""External-dataset challenger training, evaluation and gated promotion.

This module is deliberately separate from :mod:`app.train`. The normal retrain
cycle only ever uses FeedbackIQ teacher labels stored in MySQL and compares a
challenger with the champion on the frozen teacher holdout. External sentiment
data must not silently join that path, so it gets its own:

* tuning grid (class weighting, n-grams, TF-IDF limits, regularisation),
* champion/challenger evaluation on the *same untouched* external test split,
* a FeedbackIQ-domain guardrail evaluated on the teacher holdout,
* explicit ``external_only`` and ``combined`` training modes,
* registration through the existing registry, artifact and promotion machinery
  with ``update_label_count=False`` so automatic teacher-label retraining is not
  disturbed.

Category predictions are not invented for external data. The challenger reuses
the active champion's category model (or, when there is no champion, a category
model trained on teacher/synthetic data). Only the sentiment model is replaced.
"""

from __future__ import annotations

import copy
import json
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Sequence

import joblib

from app import evaluation
from app import external_dataset
from app import model_store
from app import registry as model_registry
from app import train
from app.dataset import Example, all_examples as load_synthetic_examples
from app.external_dataset import ExternalDataset, ExternalExample
from app.labels import ALLOWED_CATEGORIES, ALLOWED_SENTIMENTS

RANDOM_STATE = 42
TRAINING_MODES = ("external_only", "combined")

DEFAULT_TUNING_SAMPLES = 30000
DEFAULT_QUICK_SAMPLES = 6000
DEFAULT_EXTERNAL_MIN_F1 = 0.45
DEFAULT_EXTERNAL_MIN_ACCURACY = 0.55
DEFAULT_EXTERNAL_MAX_CLASS_F1_DROP = 0.10
DEFAULT_EXTERNAL_MAX_DOMAIN_F1_DROP = 0.03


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


def tuning_enabled() -> bool:
    return _env_bool("ML_EXTERNAL_TUNING_ENABLED", True)


def tuning_sample_size(quick: bool = False) -> int:
    if quick:
        return max(
            1,
            _env_int("ML_EXTERNAL_QUICK_TUNING_SAMPLES", DEFAULT_QUICK_SAMPLES),
        )
    return max(0, _env_int("ML_EXTERNAL_TUNING_SAMPLES", DEFAULT_TUNING_SAMPLES))


def external_min_f1() -> float:
    return _env_float("ML_EXTERNAL_MIN_SENTIMENT_MACRO_F1", DEFAULT_EXTERNAL_MIN_F1)


def external_min_accuracy() -> float:
    return _env_float("ML_EXTERNAL_MIN_SENTIMENT_ACCURACY", DEFAULT_EXTERNAL_MIN_ACCURACY)


def external_max_class_f1_drop() -> float:
    return _env_float(
        "ML_EXTERNAL_MAX_CLASS_F1_DROP", DEFAULT_EXTERNAL_MAX_CLASS_F1_DROP
    )


def external_max_domain_f1_drop() -> float:
    return _env_float(
        "ML_EXTERNAL_MAX_DOMAIN_F1_DROP", DEFAULT_EXTERNAL_MAX_DOMAIN_F1_DROP
    )


# ---------------------------------------------------------------------------
# Tuning grid
# ---------------------------------------------------------------------------
VECTORIZER_GRID = {
    "word12": {
        "analyzer": "word",
        "ngram_range": (1, 2),
        "min_df": 2,
        "max_features": 200000,
        "sublinear_tf": True,
        "lowercase": True,
        "dtype": "float32",
    },
    "word1": {
        "analyzer": "word",
        "ngram_range": (1, 1),
        "min_df": 2,
        "max_features": 200000,
        "sublinear_tf": True,
        "lowercase": True,
        "dtype": "float32",
    },
    "word12_min3": {
        "analyzer": "word",
        "ngram_range": (1, 2),
        "min_df": 3,
        "max_features": 150000,
        "sublinear_tf": True,
        "lowercase": True,
        "dtype": "float32",
    },
    "char_wb_3_5": {
        "analyzer": "char_wb",
        "ngram_range": (3, 5),
        "min_df": 2,
        "max_features": 150000,
        "sublinear_tf": True,
        "lowercase": True,
        "dtype": "float32",
    },
}

CLASSIFIER_GRID = {
    "balanced_c0.5": {"C": 0.5, "class_weight": "balanced"},
    "balanced_c1": {"C": 1.0, "class_weight": "balanced"},
    "balanced_c2": {"C": 2.0, "class_weight": "balanced"},
    "unweighted_c1": {"C": 1.0, "class_weight": None},
}


@dataclass
class TuningTrial:
    vectorizer: str
    classifier: str
    validationMacroF1: float
    validationAccuracy: float
    fitSeconds: float
    features: int | None = None

    def to_dict(self) -> dict:
        return {
            "vectorizer": self.vectorizer,
            "classifier": self.classifier,
            "validationMacroF1": round(self.validationMacroF1, 4),
            "validationAccuracy": round(self.validationAccuracy, 4),
            "fitSeconds": round(self.fitSeconds, 2),
            "features": self.features,
        }


@dataclass
class TuningResult:
    vectorizer: str
    classifier: str
    vectorizerConfig: dict
    classifierConfig: dict
    validationMacroF1: float
    validationAccuracy: float
    trials: list[TuningTrial] = field(default_factory=list)
    tuningSamples: int = 0
    validationSamples: int = 0
    seconds: float = 0.0

    def to_dict(self) -> dict:
        return {
            "vectorizer": self.vectorizer,
            "classifier": self.classifier,
            "vectorizerConfig": _json_safe(self.vectorizerConfig),
            "classifierConfig": _json_safe(self.classifierConfig),
            "validationMacroF1": round(self.validationMacroF1, 4),
            "validationAccuracy": round(self.validationAccuracy, 4),
            "tuningSamples": self.tuningSamples,
            "validationSamples": self.validationSamples,
            "seconds": round(self.seconds, 2),
            "trials": [trial.to_dict() for trial in self.trials],
        }


def _json_safe(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def _build_vectorizer(config: dict):
    import numpy as np
    from sklearn.feature_extraction.text import TfidfVectorizer

    options = dict(config)
    options.pop("dtype", None)
    return TfidfVectorizer(dtype=np.float32, **options)


def _build_classifier(config: dict):
    from sklearn.linear_model import LogisticRegression

    return LogisticRegression(
        max_iter=1000,
        random_state=RANDOM_STATE,
        solver="lbfgs",
        n_jobs=None,
        **config,
    )


def _build_pipeline(vectorizer_config: dict, classifier_config: dict):
    from sklearn.pipeline import Pipeline

    return Pipeline(
        steps=[
            ("tfidf", _build_vectorizer(vectorizer_config)),
            ("clf", _build_classifier(classifier_config)),
        ]
    )


def _texts_labels(examples: Iterable[ExternalExample]) -> tuple[list[str], list[str]]:
    texts: list[str] = []
    labels: list[str] = []
    for example in examples:
        text = str(example.text).strip()
        sentiment = str(example.sentiment).strip().upper()
        if text and sentiment in ALLOWED_SENTIMENTS:
            texts.append(text)
            labels.append(sentiment)
    return texts, labels


def _stratified_sample(
    texts: Sequence[str], labels: Sequence[str], sample_size: int
) -> tuple[list[str], list[str]]:
    if sample_size <= 0 or sample_size >= len(texts):
        return list(texts), list(labels)
    from sklearn.model_selection import train_test_split

    # Keep every class represented in the tuning sample.
    sample_texts, _, sample_labels, _ = train_test_split(
        list(texts),
        list(labels),
        train_size=sample_size,
        random_state=RANDOM_STATE,
        stratify=list(labels),
    )
    return sample_texts, sample_labels


def tune_sentiment_model(
    train_examples: Iterable[ExternalExample],
    validation_examples: Iterable[ExternalExample],
    *,
    quick: bool = False,
) -> TuningResult:
    """Grid-search TF-IDF + Logistic Regression on train, score on validation.

    The vectorizer is fitted once per candidate configuration and reused across
    classifiers. Only the validation split is used for selection; the external
    test split stays untouched until the final challenger is evaluated.
    """
    from sklearn.metrics import accuracy_score, f1_score

    started = time.time()
    train_texts, train_labels = _texts_labels(train_examples)
    validation_texts, validation_labels = _texts_labels(validation_examples)
    if not train_texts or not validation_texts:
        raise ValueError("External tuning requires non-empty train and validation splits.")

    train_texts, train_labels = _stratified_sample(
        train_texts, train_labels, tuning_sample_size(quick)
    )

    best: TuningResult | None = None
    trials: list[TuningTrial] = []
    for vectorizer_name, vectorizer_config in VECTORIZER_GRID.items():
        vectorizer = _build_vectorizer(vectorizer_config)
        matrix_train = vectorizer.fit_transform(train_texts)
        matrix_validation = vectorizer.transform(validation_texts)
        for classifier_name, classifier_config in CLASSIFIER_GRID.items():
            fit_started = time.time()
            classifier = _build_classifier(classifier_config)
            classifier.fit(matrix_train, train_labels)
            predictions = classifier.predict(matrix_validation)
            macro_f1 = float(f1_score(validation_labels, predictions, average="macro", zero_division=0))
            accuracy = float(accuracy_score(validation_labels, predictions))
            fit_seconds = time.time() - fit_started
            trials.append(
                TuningTrial(
                    vectorizer=vectorizer_name,
                    classifier=classifier_name,
                    validationMacroF1=macro_f1,
                    validationAccuracy=accuracy,
                    fitSeconds=fit_seconds,
                    features=int(matrix_train.shape[1]),
                )
            )
            if best is None or (macro_f1, accuracy) > (
                best.validationMacroF1,
                best.validationAccuracy,
            ):
                best = TuningResult(
                    vectorizer=vectorizer_name,
                    classifier=classifier_name,
                    vectorizerConfig=dict(vectorizer_config),
                    classifierConfig=dict(classifier_config),
                    validationMacroF1=macro_f1,
                    validationAccuracy=accuracy,
                    tuningSamples=len(train_texts),
                    validationSamples=len(validation_texts),
                )
        del matrix_train, matrix_validation

    assert best is not None
    best.trials = trials
    best.seconds = time.time() - started
    return best


def fixed_tuning(vectorizer_name: str = "word12", classifier_name: str = "balanced_c1") -> TuningResult:
    """Return a tuning result without running the grid (tests / CLI overrides)."""
    vectorizer_config = dict(VECTORIZER_GRID[vectorizer_name])
    classifier_config = dict(CLASSIFIER_GRID[classifier_name])
    return TuningResult(
        vectorizer=vectorizer_name,
        classifier=classifier_name,
        vectorizerConfig=vectorizer_config,
        classifierConfig=classifier_config,
        validationMacroF1=0.0,
        validationAccuracy=0.0,
    )


# ---------------------------------------------------------------------------
# Champion / domain helpers
# ---------------------------------------------------------------------------
def _load_teacher_examples() -> list[Example]:
    """Load FeedbackIQ teacher labels, preferring MySQL then DuckDB."""
    try:
        examples = train.real_examples_from_mysql()
        if examples:
            return examples
    except Exception:
        pass
    try:
        return train.real_examples_from_store()
    except Exception:
        return []


def _carry_over_category_model(
    champion_category,
    teacher_train: list[Example],
    fallback_warnings: list[str],
):
    """Copy the champion category model, or build a safe fallback.

    External sentiment data has no FeedbackIQ categories. Reusing the champion's
    category model avoids inventing categories and keeps the ``/analyze``
    response shape unchanged.
    """
    if champion_category is not None:
        try:
            return copy.deepcopy(champion_category), "champion"
        except Exception as exc:  # pragma: no cover - defensive
            fallback_warnings.append(f"Champion category model could not be copied: {exc}")

    if teacher_train:
        categories = {example.category for example in teacher_train}
        if len(categories) >= 2:
            try:
                model = train._build_pipeline()
                model.fit(
                    [example.text for example in teacher_train],
                    [example.category for example in teacher_train],
                )
                fallback_warnings.append(
                    "No champion category model was available; trained a category model on "
                    "FeedbackIQ teacher labels."
                )
                return model, "teacher_labels"
            except Exception as exc:
                fallback_warnings.append(f"Teacher category model failed: {exc}")

    synthetic = load_synthetic_examples()
    model = train._build_pipeline()
    model.fit(
        [example.text for example in synthetic],
        [example.category for example in synthetic],
    )
    fallback_warnings.append(
        "No champion category model was available; trained the category model on the "
        "synthetic development dataset."
    )
    return model, "synthetic"


def _category_metrics_block(
    champion_metrics: dict,
    category_model,
    sentiment_model,
    domain_eval: evaluation.EvalDataset | None,
) -> dict:
    block = (champion_metrics or {}).get("categoryModel")
    if block:
        return dict(block)
    if domain_eval and domain_eval.examples:
        try:
            return evaluation.evaluate_models(
                sentiment_model, category_model, domain_eval.examples
            )["categoryModel"]
        except Exception:
            pass
    return {
        "accuracy": 0.0,
        "macroPrecision": 0.0,
        "macroRecall": 0.0,
        "macroF1": 0.0,
        "labels": list(ALLOWED_CATEGORIES),
        "perClass": [],
        "confusionMatrix": [],
    }


def _domain_block(
    champion_sentiment,
    challenger_sentiment,
    domain_eval: evaluation.EvalDataset | None,
    *,
    reference_version: str | None = None,
    reference_source: str | None = None,
    reference_holdout_aligned: bool = True,
    active_version: str | None = None,
) -> dict:
    if domain_eval is None or not domain_eval.examples:
        return {
            "kind": evaluation.TEACHER_HOLDOUT,
            "available": False,
            "reason": "No FeedbackIQ teacher holdout is available for the domain guardrail.",
            "champion": None,
            "challenger": None,
            "sentimentMacroF1Delta": None,
            "referenceVersion": reference_version,
            "referenceSource": reference_source,
            "referenceHoldoutAligned": reference_holdout_aligned,
            "activeVersion": active_version,
        }
    champion_block = None
    if champion_sentiment is not None:
        champion_block = evaluation.evaluate_sentiment_model(
            champion_sentiment, domain_eval.examples
        )
    challenger_block = evaluation.evaluate_sentiment_model(
        challenger_sentiment, domain_eval.examples
    )
    delta = None
    if champion_block is not None:
        delta = round(
            float(challenger_block.get("macroF1") or 0.0)
            - float(champion_block.get("macroF1") or 0.0),
            4,
        )
    note = None
    if reference_source == "prior_holdout_aligned_version":
        note = (
            f"The active champion {active_version} predates the frozen holdout, so its "
            f"domain score is inflated by legacy leakage. The guardrail uses the clean "
            f"holdout-aligned reference {reference_version} instead."
        )
    return {
        "kind": evaluation.TEACHER_HOLDOUT,
        "available": True,
        "humanAdjudicated": False,
        "size": len(domain_eval.examples),
        "fingerprint": domain_eval.fingerprint,
        "champion": champion_block,
        "challenger": challenger_block,
        "sentimentMacroF1Delta": delta,
        "referenceVersion": reference_version,
        "referenceSource": reference_source,
        "referenceHoldoutAligned": reference_holdout_aligned,
        "activeVersion": active_version,
        "note": note,
    }


def _find_domain_reference(active_entry: dict | None):
    """Pick a clean, holdout-aligned sentiment model for the domain guardrail.

    The legacy v1 champion was trained before the frozen holdout existed and
    therefore saw many of its records. Comparing a new challenger against that
    inflated score would reject every honest model. When the active champion is
    not holdout-aligned we fall back to the newest prior version that is.
    """
    if active_entry is not None and active_entry.get("holdoutAligned"):
        return None  # the active champion itself is clean
    registry = model_registry.load_registry()
    active_version = active_entry.get("version") if active_entry else None
    for entry in reversed(registry.get("versions") or []):
        if not entry.get("holdoutAligned"):
            continue
        if entry.get("version") == active_version:
            continue
        directory = model_registry.version_dir(entry["version"])
        path = directory / "sentiment_model.joblib"
        if not path.exists():
            continue
        try:
            return entry, joblib.load(path)
        except Exception:
            continue
    return None


# ---------------------------------------------------------------------------
# Promotion decision
# ---------------------------------------------------------------------------
def external_promotion_decision(
    candidate: dict,
    *,
    champion_external: dict | None,
    active_entry: dict | None,
    rule: dict,
    force: bool = False,
) -> dict:
    """Gate an external challenger on external quality plus a domain guardrail.

    ``candidate`` must contain the external sentiment block (top level), the
    carried-over category block and ``domainEvaluation`` with champion and
    challenger sentiment blocks on the same teacher holdout.
    """
    candidate_f1 = float(candidate.get("macroF1") or 0.0)
    candidate_accuracy = float(candidate.get("accuracy") or 0.0)
    category_f1 = float((candidate.get("categoryModel") or {}).get("macroF1") or 0.0)
    eval_dataset = candidate.get("evaluationDataset") or {}
    domain = candidate.get("domainEvaluation") or {}
    domain_champion = domain.get("champion") or {}
    domain_challenger = domain.get("challenger") or {}

    decision = {
        "promoted": False,
        "reason": "",
        "previousVersion": active_entry.get("version") if active_entry else None,
        "primaryMetric": "externalSentimentMacroF1",
        "candidateExternalSentimentMacroF1": round(candidate_f1, 4),
        "candidateExternalAccuracy": round(candidate_accuracy, 4),
        "candidateCategoryMacroF1": round(category_f1, 4),
        "activeExternalSentimentMacroF1": None,
        "externalSentimentMacroF1Delta": None,
        "candidateDomainSentimentMacroF1": round(
            float(domain_challenger.get("macroF1") or 0.0), 4
        ) if domain_challenger else None,
        "activeDomainSentimentMacroF1": round(
            float(domain_champion.get("macroF1") or 0.0), 4
        ) if domain_champion else None,
        "domainSentimentMacroF1Delta": domain.get("sentimentMacroF1Delta"),
        "domainReferenceVersion": domain.get("referenceVersion"),
        "domainReferenceSource": domain.get("referenceSource"),
        "domainReferenceHoldoutAligned": domain.get("referenceHoldoutAligned"),
        "minimumQualityPassed": None,
        "domainGuardrailPassed": None,
        "evaluationDatasetKind": eval_dataset.get("kind"),
        "humanAdjudicated": bool(eval_dataset.get("humanAdjudicated")),
        "externalDataset": candidate.get("externalDataset"),
    }

    if force:
        decision.update(
            promoted=True,
            reason=(
                "Manual external retrain forced promotion after artifact and prediction "
                "smoke tests."
            ),
        )
        return decision

    if eval_dataset.get("promotionBlocked"):
        decision["reason"] = (
            "Promotion blocked: "
            + (eval_dataset.get("blockReason") or "the external test set is not usable.")
        )
        return decision

    if rule.get("requireHumanAdjudicatedTest") and not eval_dataset.get("humanAdjudicated"):
        decision["reason"] = (
            "Promotion blocked pending a FeedbackIQ human-adjudicated test set "
            "(ML_REQUIRE_HUMAN_ADJUDICATED_TEST=true). External dataset annotations are "
            "not FeedbackIQ human-adjudicated labels."
        )
        return decision

    min_f1 = float(rule.get("minSentimentMacroF1", 0.45))
    min_accuracy = float(rule.get("minSentimentAccuracy", 0.55))
    if candidate_f1 < min_f1:
        decision["minimumQualityPassed"] = False
        decision["reason"] = (
            f"Challenger external sentiment macro-F1 {candidate_f1:.4f} is below the "
            f"minimum {min_f1:.4f}."
        )
        return decision
    if candidate_accuracy < min_accuracy:
        decision["minimumQualityPassed"] = False
        decision["reason"] = (
            f"Challenger external sentiment accuracy {candidate_accuracy:.4f} is below "
            f"the minimum {min_accuracy:.4f}."
        )
        return decision
    min_category = float(rule.get("minCategoryMacroF1", 0.30))
    if category_f1 > 0.0 and category_f1 < min_category:
        decision["minimumQualityPassed"] = False
        decision["reason"] = (
            f"Carried-over category macro-F1 {category_f1:.4f} is below the minimum "
            f"{min_category:.4f}."
        )
        return decision
    decision["minimumQualityPassed"] = True

    if active_entry is None or not active_entry.get("holdoutAligned"):
        decision.update(
            promoted=True,
            reason=(
                "Baseline established: no holdout-aligned champion exists, so this "
                f"external challenger becomes the reference. External sentiment macro-F1 "
                f"{candidate_f1:.4f}."
            ),
        )
        return decision

    if champion_external is None:
        decision["reason"] = (
            "Promotion blocked: the active champion could not be evaluated on the same "
            "external test split."
        )
        return decision

    champion_f1 = float(champion_external.get("macroF1") or 0.0)
    external_delta = round(candidate_f1 - champion_f1, 4)
    decision.update(
        activeExternalSentimentMacroF1=round(champion_f1, 4),
        externalSentimentMacroF1Delta=external_delta,
    )

    if external_delta < -float(rule.get("maxSentimentF1Drop", 0.01)):
        decision["reason"] = (
            f"Rejected: external sentiment macro-F1 regressed {champion_f1:.4f} -> "
            f"{candidate_f1:.4f} (delta {external_delta:+.4f}), beyond the allowed drop "
            f"of {rule.get('maxSentimentF1Drop', 0.01):.3f}."
        )
        return decision

    # Domain guardrail: external data must not destroy FeedbackIQ-specific
    # sentiment quality. Both models are scored on the same teacher holdout.
    if not domain.get("available") or domain_champion is None or domain_challenger is None:
        decision["domainGuardrailPassed"] = False
        decision["reason"] = (
            "Promotion blocked: the FeedbackIQ teacher-holdout guardrail could not be "
            "evaluated for both models."
        )
        return decision
    if domain.get("referenceHoldoutAligned") is False:
        decision["domainGuardrailPassed"] = False
        decision["reason"] = (
            "Promotion blocked: no clean holdout-aligned domain reference is available. "
            "The active champion predates the frozen holdout, so its domain score is "
            "inflated by legacy leakage and cannot be used as a fair guardrail. A "
            "holdout-aligned version (for example v2) is required, or use --force for a "
            "controlled experiment."
        )
        return decision
    champion_domain_f1 = float(domain_champion.get("macroF1") or 0.0)
    challenger_domain_f1 = float(domain_challenger.get("macroF1") or 0.0)
    domain_delta = round(challenger_domain_f1 - champion_domain_f1, 4)
    max_drop = float(rule.get("maxDomainF1Drop", external_max_domain_f1_drop()))
    reference_label = domain.get("referenceVersion") or "active champion"
    if domain_delta < -max_drop:
        decision["domainGuardrailPassed"] = False
        decision["reason"] = (
            f"Rejected: FeedbackIQ-domain sentiment macro-F1 regressed "
            f"{champion_domain_f1:.4f} -> {challenger_domain_f1:.4f} "
            f"(delta {domain_delta:+.4f}) against clean reference {reference_label}, "
            f"beyond the allowed domain drop of {max_drop:.3f}."
        )
        return decision
    decision["domainGuardrailPassed"] = True

    if external_delta < float(rule.get("minImprovement", 0.002)):
        decision["reason"] = (
            f"Rejected: no material external improvement. Sentiment macro-F1 delta "
            f"{external_delta:+.4f}; at least {rule.get('minImprovement', 0.002):.3f} is "
            "required."
        )
        return decision

    # External per-class guardrail. Only classes with enough support are checked.
    min_support = int(rule.get("guardrailMinSupport", 5))
    max_class_drop = external_max_class_f1_drop()
    for label in ALLOWED_SENTIMENTS:
        champion_class = _class_metric(champion_external, label)
        candidate_class = _class_metric(candidate, label)
        if not champion_class or not candidate_class:
            continue
        if int(champion_class.get("support") or 0) < min_support:
            continue
        drop = round(
            float(champion_class.get("f1") or 0.0)
            - float(candidate_class.get("f1") or 0.0),
            4,
        )
        if drop > max_class_drop:
            decision["reason"] = (
                f"Rejected: external class {label} F1 dropped {drop:+.4f} "
                f"(champion {champion_class.get('f1'):.4f}, challenger "
                f"{candidate_class.get('f1'):.4f}), beyond the allowed drop of "
                f"{max_class_drop:.3f}."
            )
            return decision

    decision.update(
        promoted=True,
        reason=(
            f"Promoted: external sentiment macro-F1 {champion_f1:.4f} -> "
            f"{candidate_f1:.4f} (delta {external_delta:+.4f}); FeedbackIQ-domain "
            f"sentiment macro-F1 {champion_domain_f1:.4f} -> {challenger_domain_f1:.4f} "
            f"(delta {domain_delta:+.4f}) against clean reference {reference_label}."
        ),
    )
    return decision


def _class_metric(metrics: dict, label: str) -> dict | None:
    for row in metrics.get("perClass") or []:
        if str(row.get("label")) == label:
            return row
    return None


# ---------------------------------------------------------------------------
# Challenger construction
# ---------------------------------------------------------------------------
@dataclass
class ExternalCandidate:
    mode: str
    result: train.TrainingResult
    metrics: dict
    decision: dict
    tuning: TuningResult
    champion_external: dict | None
    champion_domain: dict | None
    combined_stats: dict | None
    warnings: list[str]

    def report(self) -> dict:
        return {
            "mode": self.mode,
            "tuning": self.tuning.to_dict(),
            "champion": {
                "external": self.champion_external,
                "domain": self.champion_domain,
            },
            "challenger": {
                "external": self.metrics.get("externalEvaluation"),
                "domain": (self.metrics.get("domainEvaluation") or {}).get("challenger"),
                "category": self.metrics.get("categoryModel"),
            },
            "decision": self.decision,
            "combinedStats": self.combined_stats,
            "warnings": self.warnings,
        }


def _external_eval_dataset(
    external: ExternalDataset,
) -> evaluation.EvalDataset:
    return evaluation.EvalDataset(
        examples=list(external.test),
        kind=evaluation.EXTERNAL_TEST,
        human_adjudicated=False,
        fingerprint=external_dataset.fingerprint(external.test),
        holdout_percent=None,
        promotion_blocked=len(external.test) == 0,
        block_reason=(
            "The external test split is empty after validation and de-duplication."
            if not external.test
            else None
        ),
    )


def _assemble_external_metrics(
    *,
    mode: str,
    external: ExternalDataset,
    tuning: TuningResult,
    challenger_sentiment,
    category_model,
    category_source: str,
    train_texts: list[str],
    train_labels: list[str],
    external_eval: evaluation.EvalDataset,
    external_block: dict,
    champion_external: dict | None,
    domain_block: dict,
    category_block: dict,
    combined_stats: dict | None,
    warnings: list[str],
) -> dict:
    sentiment_counts = {label: 0 for label in ALLOWED_SENTIMENTS}
    for label in train_labels:
        sentiment_counts[label] = sentiment_counts.get(label, 0) + 1

    all_examples = list(external.train) + list(external.validation) + list(external.test)
    train_examples = [
        ExternalExample(text=text, sentiment=label)
        for text, label in zip(train_texts, train_labels)
    ]

    notes = [
        "The sentiment challenger was trained on an external public dataset; FeedbackIQ "
        "teacher labels are not mixed in unless training mode is 'combined'.",
        "The external test split was never used for tuning or fitting; champion and "
        "challenger are scored on exactly the same records.",
        "External annotations are human labels from the source datasets, but they are "
        "not FeedbackIQ human-adjudicated labels.",
        "The category model was carried over unchanged; external data has no FeedbackIQ "
        "categories.",
        "Promotion requires external sentiment macro-F1 to improve and the FeedbackIQ "
        "teacher-holdout sentiment macro-F1 not to drop beyond the configured guardrail.",
    ]
    if mode == "combined":
        notes.append(
            "Combined mode merges external train rows with FeedbackIQ teacher training "
            "rows after de-duplication. The teacher holdout used for the guardrail is "
            "excluded from training."
        )

    metrics = {
        "available": True,
        "model": train.MODEL_NAME,
        # Keep the established API vocabulary. The external data is real labelled
        # data; the evaluation kind and externalDataset fields identify its origin.
        "dataset": "external-sentiment-dataset",
        "datasetType": train.REAL_DATASET_TYPE,
        "realDataUsed": True,
        "sufficientData": len(train_texts) >= train.REAL_MIN_TRAIN_SAMPLES,
        "dataSource": f"external:{external.dataset_id}",
        "labelSource": (
            "External public sentiment annotations (human labels from the source "
            "datasets); FeedbackIQ teacher labels are used only in combined mode and "
            "for the domain guardrail."
        ),
        "trainingMode": mode,
        "exampleCount": len(all_examples),
        "trainSize": len(train_texts),
        "testSize": len(external.test),
        "labelCounts": {
            "sentiment": sentiment_counts,
            "category": dict(category_block.get("labelCounts") or {}),
        },
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "evaluationDataset": external_eval.to_dict(),
        "datasetFingerprint": external_dataset.fingerprint(all_examples),
        "trainingDatasetFingerprint": external_dataset.fingerprint(train_examples),
        "vectorizerVersion": f"{tuning.vectorizer}-external-v1",
        "sentimentClassifierVersion": f"{tuning.classifier}-external-v1",
        "categoryClassifierVersion": f"carried-over-{category_source}-v1",
        "warnings": warnings,
        "notes": notes,
        **external_block,
        "externalEvaluation": {
            **external_block,
            "kind": evaluation.EXTERNAL_TEST,
            "datasetId": external.dataset_id,
            "revision": external.revision,
            "license": external.license,
            "champion": champion_external,
        },
        "domainEvaluation": domain_block,
        "externalDataset": external.summary(),
        "categoryModel": category_block,
        "training": {
            "mode": mode,
            "tuning": tuning.to_dict(),
            "combinedStats": combined_stats,
            "categorySource": category_source,
        },
    }
    return metrics


def train_external_challenger(
    mode: str = "external_only",
    *,
    external: ExternalDataset | None = None,
    tuning: TuningResult | None = None,
    quick: bool = False,
    force: bool = False,
) -> ExternalCandidate:
    """Build an external sentiment challenger in memory.

    Nothing is registered or promoted here. Call
    :func:`register_external_candidate` (or the CLI) after selecting the best
    candidate.
    """
    mode = str(mode).strip().lower()
    if mode not in TRAINING_MODES:
        raise ValueError(f"Unsupported external training mode: {mode!r}")

    warnings: list[str] = []
    external = external or external_dataset.load_external_dataset()
    if not external.train:
        raise ValueError("The external training split is empty after validation.")

    teacher_examples = _load_teacher_examples()
    teacher_train: list[Example] = []
    domain_eval: evaluation.EvalDataset | None = None
    if teacher_examples:
        teacher_train, domain_eval, split_warnings = evaluation.build_training_split(
            teacher_examples
        )
        warnings.extend(split_warnings)
    else:
        warnings.append(
            "No FeedbackIQ teacher labels were available; the domain guardrail cannot be "
            "evaluated."
        )

    if tuning is None:
        if tuning_enabled():
            tuning = tune_sentiment_model(
                external.train, external.validation, quick=quick
            )
        else:
            tuning = fixed_tuning()

    # Fit the selected configuration on the full chosen training set.
    if mode == "combined":
        if not teacher_train:
            warnings.append(
                "Combined mode requested but no teacher training rows were available; "
                "falling back to external_only."
            )
            mode = "external_only"
            combined_stats = None
            train_examples: list[ExternalExample] = list(external.train)
        else:
            train_examples, combined_stats = external_dataset.combine_external_with_teacher(
                external.train, teacher_train
            )
    else:
        combined_stats = None
        train_examples = list(external.train)

    train_texts, train_labels = _texts_labels(train_examples)
    if len(set(train_labels)) < 2:
        raise ValueError("External training data must contain at least two sentiment classes.")

    challenger = _build_pipeline(tuning.vectorizerConfig, tuning.classifierConfig)
    challenger.fit(train_texts, train_labels)

    registry = model_registry.load_registry()
    active_entry = model_registry.active_entry(registry)

    champion_models = train.load_active_models()
    champion_sentiment = champion_models[0] if champion_models else None
    champion_category = champion_models[1] if champion_models else None
    category_model, category_source = _carry_over_category_model(
        champion_category, teacher_train, warnings
    )

    # The legacy champion predates the frozen holdout, so its teacher-holdout
    # score is inflated by leakage. Use the newest clean, holdout-aligned
    # version as the domain guardrail reference when necessary.
    domain_reference = _find_domain_reference(active_entry)
    if domain_reference is not None:
        reference_entry, reference_sentiment = domain_reference
        reference_version = reference_entry.get("version")
        reference_source = "prior_holdout_aligned_version"
        reference_holdout_aligned = True
    else:
        reference_sentiment = champion_sentiment
        reference_version = active_entry.get("version") if active_entry else None
        if active_entry is not None and active_entry.get("holdoutAligned"):
            reference_source = "active_champion"
            reference_holdout_aligned = True
        else:
            reference_source = "active_champion_not_holdout_aligned"
            reference_holdout_aligned = False

    external_eval = _external_eval_dataset(external)
    external_block = evaluation.evaluate_sentiment_model(challenger, external.test)
    champion_external = (
        evaluation.evaluate_sentiment_model(champion_sentiment, external.test)
        if champion_sentiment is not None
        else None
    )
    domain_block = _domain_block(
        reference_sentiment,
        challenger,
        domain_eval,
        reference_version=reference_version,
        reference_source=reference_source,
        reference_holdout_aligned=reference_holdout_aligned,
        active_version=active_entry.get("version") if active_entry else None,
    )
    category_block = _category_metrics_block(
        train.active_metrics(), category_model, challenger, domain_eval
    )

    metrics = _assemble_external_metrics(
        mode=mode,
        external=external,
        tuning=tuning,
        challenger_sentiment=challenger,
        category_model=category_model,
        category_source=category_source,
        train_texts=train_texts,
        train_labels=train_labels,
        external_eval=external_eval,
        external_block=external_block,
        champion_external=champion_external,
        domain_block=domain_block,
        category_block=category_block,
        combined_stats=combined_stats,
        warnings=warnings,
    )
    metrics["activeVersionAtTraining"] = active_entry.get("version") if active_entry else None
    metrics["domainReference"] = {
        "version": reference_version,
        "source": reference_source,
        "holdoutAligned": reference_holdout_aligned,
    }

    # An external comparison is valid even for a legacy champion because both
    # models are scored on the same external test split, so do not let the
    # legacy flag auto-promote the challenger.
    comparison_entry = dict(active_entry) if active_entry else None
    if comparison_entry is not None:
        comparison_entry["holdoutAligned"] = True

    decision = external_promotion_decision(
        metrics,
        champion_external=champion_external,
        active_entry=comparison_entry,
        rule=train.promotion_rule(),
        force=force,
    )
    metrics["promotion"] = decision

    result = train.TrainingResult(
        sentiment_model=challenger,
        category_model=category_model,
        metrics=metrics,
        evaluation=external_eval,
        train_size=len(train_texts),
    )
    return ExternalCandidate(
        mode=mode,
        result=result,
        metrics=metrics,
        decision=decision,
        tuning=tuning,
        champion_external=champion_external,
        champion_domain=domain_block.get("champion"),
        combined_stats=combined_stats,
        warnings=warnings,
    )


def register_external_candidate(
    candidate: ExternalCandidate,
    *,
    trigger: str = "external_manual",
    decide: bool = True,
) -> dict:
    """Persist an external challenger through the normal registry machinery."""
    smoke_ok, smoke_message = train._validate_artifacts(
        candidate.result.sentiment_model, candidate.result.category_model
    )
    if not smoke_ok:
        raise ValueError(f"External challenger failed artifact/prediction smoke test: {smoke_message}")

    decision = candidate.decision
    if not decide:
        decision = {
            **decision,
            "promoted": False,
            "reason": "Dry run: external challenger recorded without promotion.",
            "decidedBy": "external_experiment",
        }

    registry = model_registry.load_registry()
    evaluated_label_count = int(registry.get("lastEvaluatedLabelCount") or 0)
    outcome = train._register_candidate(
        candidate.result,
        decision,
        trigger=trigger,
        evaluated_label_count=evaluated_label_count,
        new_labels=0,
        duration_ms=0,
        update_label_count=False,
    )
    candidate.metrics["version"] = outcome["version"]
    return outcome


def evaluate_latest_external_version() -> dict:
    """Return the most recent external evaluation recorded in the registry."""
    registry = model_registry.load_registry()
    for entry in reversed(registry.get("versions") or []):
        if entry.get("externalEvaluation"):
            return {
                "version": entry.get("version"),
                "activeVersion": registry.get("activeVersion"),
                "status": entry.get("status"),
                "externalDataset": entry.get("externalDataset"),
                "externalEvaluation": entry.get("externalEvaluation"),
                "domainEvaluation": entry.get("domainEvaluation"),
                "trainingMode": entry.get("trainingMode"),
                "promotion": entry.get("promotion"),
                "trainedAt": entry.get("trainedAt"),
            }
    return {
        "available": False,
        "message": "No external-dataset model version has been registered yet.",
        "activeVersion": registry.get("activeVersion"),
    }


# ---------------------------------------------------------------------------
# Experiment orchestration
# ---------------------------------------------------------------------------
def run_experiment(
    modes: Sequence[str] = ("external_only", "combined"),
    *,
    promote: bool = False,
    quick: bool = False,
    force: bool = False,
    external: ExternalDataset | None = None,
    tuning: TuningResult | None = None,
) -> dict:
    """Tune once, evaluate one or two challengers and optionally promote the best."""
    started = time.time()
    modes = [str(mode).strip().lower() for mode in modes]
    for mode in modes:
        if mode not in TRAINING_MODES:
            raise ValueError(f"Unsupported external training mode: {mode!r}")

    external = external or external_dataset.load_external_dataset()
    if tuning is None:
        tuning = (
            tune_sentiment_model(external.train, external.validation, quick=quick)
            if tuning_enabled()
            else fixed_tuning()
        )

    candidates: list[ExternalCandidate] = []
    for mode in modes:
        candidates.append(
            train_external_challenger(
                mode,
                external=external,
                tuning=tuning,
                quick=quick,
                force=force,
            )
        )

    # Pick the best valid candidate: prefer one whose promotion decision passed,
    # then the highest external macro-F1, then the highest domain macro-F1.
    def _score(candidate: ExternalCandidate) -> tuple:
        external_f1 = float(candidate.metrics.get("macroF1") or 0.0)
        domain_f1 = float(
            (candidate.metrics.get("domainEvaluation") or {})
            .get("challenger", {})
            .get("macroF1")
            or 0.0
        )
        return (1 if candidate.decision.get("promoted") else 0, external_f1, domain_f1)

    selected = max(candidates, key=_score)
    for candidate in candidates:
        if candidate is selected:
            continue
        # Preserve a genuine rejection reason. Only a candidate that would have
        # been promoted but lost the head-to-head gets the "Not selected" note.
        if candidate.decision.get("promoted"):
            candidate.decision = {
                **candidate.decision,
                "promoted": False,
                "reason": (
                    "Not selected: the other external candidate had a better external "
                    "sentiment macro-F1 or a passing promotion decision."
                ),
            }
        candidate.decision["selectedMode"] = selected.mode
        candidate.metrics["promotion"] = candidate.decision
    selected.decision["selectedMode"] = selected.mode
    selected.metrics["promotion"] = selected.decision

    registration: list[dict] = []
    if promote:
        # Register non-selected candidates first so the selected challenger is the
        # final version and, if eligible, the active champion.
        ordered = [candidate for candidate in candidates if candidate is not selected]
        ordered.append(selected)
        for candidate in ordered:
            outcome = register_external_candidate(
                candidate,
                trigger="external_manual",
                decide=True,
            )
            registration.append(
                {
                    "mode": candidate.mode,
                    "version": outcome["version"],
                    "promoted": outcome["promoted"],
                    "activeVersion": outcome["activeVersion"],
                    "decision": candidate.decision,
                }
            )

    finished = time.time()
    report = {
        "experiment": "feedbackiq-external-sentiment-integration",
        "startedAt": datetime.fromtimestamp(started, tz=timezone.utc).isoformat(),
        "finishedAt": datetime.fromtimestamp(finished, tz=timezone.utc).isoformat(),
        "durationSeconds": round(finished - started, 2),
        "promoteRequested": bool(promote),
        "quick": bool(quick),
        "dataset": external.summary(),
        "tuning": tuning.to_dict(),
        "modes": [candidate.report() for candidate in candidates],
        "selectedMode": selected.mode,
        "registration": registration,
        "activeVersion": model_registry.load_registry().get("activeVersion"),
    }
    return report


def write_report(report: dict, path: str | Path) -> Path:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(target.suffix + ".tmp")
    temporary.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(temporary, target)
    return target
