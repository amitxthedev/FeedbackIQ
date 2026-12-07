"""Frozen evaluation sets and held-out metrics for champion/challenger comparison.

Two evaluation sources are supported, in order of preference:

1. A human-adjudicated test set at ``ML_HUMAN_TEST_SET_PATH`` (JSON Lines with
   ``text``, ``sentiment`` and ``category``). When present it is used for every
   challenger, so the champion and challenger are always scored on exactly the
   same records.
2. A deterministic teacher-label holdout. Each teacher-labelled record is
   assigned to a stable bucket from a SHA-256 hash of its content. Records in
   the holdout bucket are *never* used to fit a challenger. This makes the
   comparison reproducible and prevents train/test leakage even though the
   labels come from Gemini rather than a human reviewer.

The dataset kind is recorded in every metrics payload. The UI and API must never
describe teacher labels as human-adjudicated.
"""

from __future__ import annotations

import hashlib
import json
import os
from dataclasses import dataclass
from pathlib import Path

from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)

from app.dataset import Example
from app.labels import ALLOWED_CATEGORIES, ALLOWED_SENTIMENTS

BASE_DIR = Path(__file__).resolve().parent.parent

HUMAN_ADJUDICATED = "HUMAN_ADJUDICATED"
TEACHER_HOLDOUT = "TEACHER_HOLDOUT"
SYNTHETIC_HOLDOUT = "SYNTHETIC_HOLDOUT"
EXTERNAL_TEST = "EXTERNAL_TEST"

DEFAULT_HOLDOUT_PERCENT = 20
DEFAULT_MIN_TEST_SAMPLES = 50

SEPARATOR = "\u241f"


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def holdout_percent() -> int:
    return max(5, min(50, _env_int("ML_HOLDOUT_PERCENT", DEFAULT_HOLDOUT_PERCENT)))


def min_test_samples() -> int:
    return max(1, _env_int("ML_MIN_TEST_SAMPLES", DEFAULT_MIN_TEST_SAMPLES))


def human_test_set_path() -> Path:
    configured = os.getenv("ML_HUMAN_TEST_SET_PATH", "").strip()
    if configured:
        return Path(configured)
    return BASE_DIR / "data" / "human_test_set.jsonl"


def example_key(example: Example) -> str:
    return f"{example.text}{SEPARATOR}{example.sentiment}{SEPARATOR}{example.category}"


def bucket(example: Example) -> int:
    digest = hashlib.sha256(example_key(example).encode("utf-8")).hexdigest()
    return int(digest[:8], 16) % 100


def fingerprint(examples: list[Example]) -> str:
    if not examples:
        return "empty"
    digest = hashlib.sha256()
    for key in sorted({example_key(example) for example in examples}):
        digest.update(key.encode("utf-8"))
        digest.update(b"\n")
    return digest.hexdigest()[:16]


@dataclass
class EvalDataset:
    examples: list[Example]
    kind: str
    human_adjudicated: bool
    fingerprint: str
    holdout_percent: int | None
    promotion_blocked: bool
    block_reason: str | None = None

    def to_dict(self) -> dict:
        description = {
            HUMAN_ADJUDICATED: "Frozen human-adjudicated test set.",
            TEACHER_HOLDOUT: (
                "Frozen holdout of Gemini teacher-labelled reviews. Labels are LLM-generated, "
                "not human-adjudicated."
            ),
            SYNTHETIC_HOLDOUT: (
                "Holdout split of the synthetic author-written dataset. Used for development only."
            ),
            EXTERNAL_TEST: (
                "Independent external sentiment test set. Labels come from the external "
                "dataset's human annotations; they are not FeedbackIQ human-adjudicated labels."
            ),
        }.get(self.kind, self.kind)
        return {
            "kind": self.kind,
            "humanAdjudicated": self.human_adjudicated,
            "fingerprint": self.fingerprint,
            "size": len(self.examples),
            "holdoutPercent": self.holdout_percent,
            "promotionBlocked": self.promotion_blocked,
            "blockReason": self.block_reason,
            "description": description,
        }


def _valid_rows(rows, warnings: list[str]) -> list[Example]:
    examples: list[Example] = []
    seen: set[str] = set()
    for index, row in enumerate(rows):
        text = str(row.get("text") or "").strip()
        sentiment = str(row.get("sentiment") or "").strip()
        category = str(row.get("category") or "").strip()
        if sentiment not in ALLOWED_SENTIMENTS or category not in ALLOWED_CATEGORIES or not text:
            warnings.append(f"human_test_set.jsonl line {index + 1} skipped: unsupported label.")
            continue
        example = Example(text=text, sentiment=sentiment, category=category)
        key = example_key(example)
        if key not in seen:
            seen.add(key)
            examples.append(example)
    return examples


def load_human_test_set(warnings: list[str] | None = None) -> list[Example]:
    """Load a human-adjudicated test set, returning an empty list when absent."""
    warnings = warnings if warnings is not None else []
    path = human_test_set_path()
    if not path.exists():
        return []
    examples: list[Example] = []
    try:
        with path.open("r", encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                try:
                    examples.append(json.loads(line))
                except json.JSONDecodeError:
                    warnings.append(f"human_test_set.jsonl: skipped a malformed line.")
        examples = _valid_rows(examples, warnings)
    except OSError as exc:
        warnings.append(f"human test set could not be read: {exc}")
        return []
    return examples


def build_training_split(teacher_examples: list[Example]) -> tuple[list[Example], EvalDataset, list[str]]:
    """Return (training examples, frozen evaluation set, warnings).

    Guarantees that no evaluation example is present in the training list.
    """
    warnings: list[str] = []
    human = load_human_test_set(warnings)
    minimum = min_test_samples()

    if len(human) >= minimum:
        human_keys = {example_key(example) for example in human}
        train = [example for example in teacher_examples if example_key(example) not in human_keys]
        dataset = EvalDataset(
            examples=human,
            kind=HUMAN_ADJUDICATED,
            human_adjudicated=True,
            fingerprint=fingerprint(human),
            holdout_percent=None,
            promotion_blocked=False,
        )
        return train, dataset, warnings

    if human:
        warnings.append(
            f"Human test set has {len(human)} usable rows (< {minimum}); using the teacher holdout instead."
        )

    percent = holdout_percent()
    holdout = [example for example in teacher_examples if bucket(example) < percent]
    train = [example for example in teacher_examples if bucket(example) >= percent]
    blocked = len(holdout) < minimum
    reason = None
    if blocked:
        reason = (
            f"Frozen teacher holdout has {len(holdout)} rows (< {minimum}); "
            "promotion is blocked until enough labelled data exists."
        )
    dataset = EvalDataset(
        examples=holdout,
        kind=TEACHER_HOLDOUT,
        human_adjudicated=False,
        fingerprint=fingerprint(holdout),
        holdout_percent=percent,
        promotion_blocked=blocked,
        block_reason=reason,
    )
    return train, dataset, warnings


def build_synthetic_split(examples: list[Example]) -> tuple[list[Example], EvalDataset]:
    """Deterministic split of the synthetic dataset for development metrics."""
    percent = holdout_percent()
    holdout = [example for example in examples if bucket(example) < percent]
    train = [example for example in examples if bucket(example) >= percent]
    dataset = EvalDataset(
        examples=holdout,
        kind=SYNTHETIC_HOLDOUT,
        human_adjudicated=False,
        fingerprint=fingerprint(holdout),
        holdout_percent=percent,
        promotion_blocked=True,
        block_reason="Synthetic data is not a valid basis for automatic promotion.",
    )
    return train, dataset


def _metrics_block(y_true, y_pred, labels) -> dict:
    report = classification_report(y_true, y_pred, labels=labels, output_dict=True, zero_division=0)
    per_class = []
    for label in labels:
        entry = report.get(label, {})
        per_class.append(
            {
                "label": label,
                "precision": round(float(entry.get("precision", 0.0)), 4),
                "recall": round(float(entry.get("recall", 0.0)), 4),
                "f1": round(float(entry.get("f1-score", 0.0)), 4),
                "support": int(entry.get("support", 0)),
            }
        )
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macroPrecision": round(float(precision_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macroRecall": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macroF1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "labels": list(labels),
        "perClass": per_class,
        "confusionMatrix": confusion_matrix(y_true, y_pred, labels=labels).tolist(),
        "support": len(y_true),
    }


def evaluate_sentiment_predictions(y_true, y_pred) -> dict:
    """Return the standard sentiment metrics block for already-made predictions."""
    return _metrics_block(y_true, y_pred, list(ALLOWED_SENTIMENTS))


def evaluate_sentiment_model(sentiment_model, examples) -> dict:
    """Evaluate only the sentiment model on ``examples``.

    This is used for external sentiment datasets that have no FeedbackIQ
    category labels. ``examples`` only needs ``text`` and ``sentiment``
    attributes.
    """
    if not examples:
        return {
            "accuracy": 0.0,
            "macroPrecision": 0.0,
            "macroRecall": 0.0,
            "macroF1": 0.0,
            "labels": list(ALLOWED_SENTIMENTS),
            "perClass": [],
            "confusionMatrix": [],
            "support": 0,
        }
    texts = [example.text for example in examples]
    labels = [example.sentiment for example in examples]
    predictions = list(sentiment_model.predict(texts))
    block = evaluate_sentiment_predictions(labels, predictions)
    block["support"] = len(labels)
    return block


def evaluate_models(sentiment_model, category_model, examples: list[Example]) -> dict:
    """Compute sentiment and category metrics on exactly ``examples``."""
    if not examples:
        return {
            "accuracy": 0.0,
            "macroPrecision": 0.0,
            "macroRecall": 0.0,
            "macroF1": 0.0,
            "labels": list(ALLOWED_SENTIMENTS),
            "perClass": [],
            "confusionMatrix": [],
            "categoryModel": {
                "accuracy": 0.0,
                "macroPrecision": 0.0,
                "macroRecall": 0.0,
                "macroF1": 0.0,
                "labels": list(ALLOWED_CATEGORIES),
                "perClass": [],
                "confusionMatrix": [],
            },
            "testSize": 0,
        }

    texts = [example.text for example in examples]
    sentiments = [example.sentiment for example in examples]
    categories = [example.category for example in examples]

    sentiment_predictions = list(sentiment_model.predict(texts))
    category_predictions = list(category_model.predict(texts))

    sentiment_block = _metrics_block(sentiments, sentiment_predictions, list(ALLOWED_SENTIMENTS))
    category_block = _metrics_block(categories, category_predictions, list(ALLOWED_CATEGORIES))

    return {
        "accuracy": sentiment_block["accuracy"],
        "macroPrecision": sentiment_block["macroPrecision"],
        "macroRecall": sentiment_block["macroRecall"],
        "macroF1": sentiment_block["macroF1"],
        "labels": sentiment_block["labels"],
        "perClass": sentiment_block["perClass"],
        "confusionMatrix": sentiment_block["confusionMatrix"],
        "categoryModel": category_block,
        "testSize": len(examples),
    }
