"""External sentiment challenger training and promotion tests.

These tests use tiny local fixtures and never download data or touch MySQL.
"""

from __future__ import annotations

from pathlib import Path

from app import evaluation, external_train, registry, train
from app import registry as model_registry
from app.dataset import Example
from app.external_dataset import ExternalDataset, ExternalExample
from app.labels import ALLOWED_CATEGORIES

SENTIMENT_WORDS = {
    "POSITIVE": ["love", "great", "excellent", "amazing"],
    "NEGATIVE": ["hate", "terrible", "awful", "broken"],
    "NEUTRAL": ["okay", "fine", "average", "ordinary"],
}


def teacher_examples(count: int = 120) -> list[Example]:
    examples: list[Example] = []
    for index in range(count):
        sentiment = ["POSITIVE", "NEGATIVE", "NEUTRAL"][index % 3]
        category = ALLOWED_CATEGORIES[index % len(ALLOWED_CATEGORIES)]
        word = SENTIMENT_WORDS[sentiment][index % len(SENTIMENT_WORDS[sentiment])]
        examples.append(
            Example(
                text=(
                    f"{word} teacher feedback number {index} about "
                    f"{category.lower().replace('_', ' ')}"
                ),
                sentiment=sentiment,
                category=category,
            )
        )
    return examples


def make_external_dataset(tmp_path: Path, per_class: int = 30) -> ExternalDataset:
    def rows(prefix: str) -> list[ExternalExample]:
        examples: list[ExternalExample] = []
        for sentiment, words in SENTIMENT_WORDS.items():
            for index in range(per_class):
                word = words[index % len(words)]
                examples.append(
                    ExternalExample(
                        text=f"{word} {prefix} customer review number {index}",
                        sentiment=sentiment,
                        source="fixture",
                    )
                )
        return examples

    train_rows = rows("train")
    validation_rows = rows("validation")
    test_rows = rows("test")
    manifest = {
        "schemaVersion": 1,
        "dataset": {
            "id": "fixture/sentiment",
            "revision": "fixture-revision",
            "license": "MIT",
            "sourceDatasets": ["fixture"],
            "attribution": "fixture",
            "citation": "fixture",
        },
        "rawCounts": {
            "train": len(train_rows),
            "validation": len(validation_rows),
            "test": len(test_rows),
        },
        "usableCounts": {
            "train": len(train_rows),
            "validation": len(validation_rows),
            "test": len(test_rows),
        },
        "dedup": {},
        "splits": {},
    }
    return ExternalDataset(
        dataset_id="fixture/sentiment",
        revision="fixture-revision",
        license="MIT",
        source_datasets=["fixture"],
        attribution="fixture",
        citation="fixture",
        train=train_rows,
        validation=validation_rows,
        test=test_rows,
        manifest=manifest,
        manifest_path=tmp_path / "manifest.json",
    )


def seeded_rule() -> dict:
    return {
        **train.promotion_rule(),
        "minSentimentMacroF1": 0.45,
        "minSentimentAccuracy": 0.55,
        "minCategoryMacroF1": 0.30,
        "maxSentimentF1Drop": 0.01,
        "minImprovement": 0.002,
        "maxDomainF1Drop": 0.03,
        "guardrailMinSupport": 5,
        "requireHumanAdjudicatedTest": False,
    }


def promotion_candidate(
    external_f1: float,
    domain_f1: float,
    champion_domain_f1: float,
    *,
    category_f1: float = 0.50,
    promotion_blocked: bool = False,
    human_adjudicated: bool = False,
) -> dict:
    return {
        "macroF1": external_f1,
        "accuracy": max(external_f1, 0.60),
        "macroPrecision": external_f1,
        "macroRecall": external_f1,
        "perClass": [],
        "categoryModel": {"macroF1": category_f1, "accuracy": category_f1},
        "evaluationDataset": {
            "kind": evaluation.EXTERNAL_TEST,
            "humanAdjudicated": human_adjudicated,
            "promotionBlocked": promotion_blocked,
            "blockReason": "test block" if promotion_blocked else None,
        },
        "domainEvaluation": {
            "available": True,
            "champion": {"macroF1": champion_domain_f1, "perClass": []},
            "challenger": {"macroF1": domain_f1, "perClass": []},
            "sentimentMacroF1Delta": round(domain_f1 - champion_domain_f1, 4),
        },
        "externalDataset": {"id": "fixture/sentiment"},
    }


# ---------------------------------------------------------------------------
# Promotion gate
# ---------------------------------------------------------------------------
def test_external_promotion_accepts_improvement_with_safe_domain_guardrail():
    decision = external_train.external_promotion_decision(
        promotion_candidate(0.75, 0.58, 0.60),
        champion_external={"macroF1": 0.60, "perClass": []},
        active_entry={"version": "v1", "holdoutAligned": True},
        rule=seeded_rule(),
    )

    assert decision["promoted"] is True
    assert decision["externalSentimentMacroF1Delta"] == 0.15
    assert decision["domainGuardrailPassed"] is True
    assert "Promoted" in decision["reason"]


def test_external_promotion_rejects_domain_regression():
    decision = external_train.external_promotion_decision(
        promotion_candidate(0.80, 0.55, 0.60),
        champion_external={"macroF1": 0.60, "perClass": []},
        active_entry={"version": "v1", "holdoutAligned": True},
        rule=seeded_rule(),
    )

    assert decision["promoted"] is False
    assert decision["domainGuardrailPassed"] is False
    assert "FeedbackIQ-domain" in decision["reason"]


def test_external_promotion_rejects_external_regression():
    decision = external_train.external_promotion_decision(
        promotion_candidate(0.50, 0.62, 0.60),
        champion_external={"macroF1": 0.70, "perClass": []},
        active_entry={"version": "v1", "holdoutAligned": True},
        rule=seeded_rule(),
    )

    assert decision["promoted"] is False
    assert "external sentiment macro-F1 regressed" in decision["reason"]


def test_external_promotion_blocks_without_domain_holdout():
    candidate = promotion_candidate(0.80, 0.60, 0.60)
    candidate["domainEvaluation"] = {
        "available": False,
        "champion": None,
        "challenger": None,
        "sentimentMacroF1Delta": None,
    }
    decision = external_train.external_promotion_decision(
        candidate,
        champion_external={"macroF1": 0.60, "perClass": []},
        active_entry={"version": "v1", "holdoutAligned": True},
        rule=seeded_rule(),
    )

    assert decision["promoted"] is False
    assert "guardrail could not be evaluated" in decision["reason"]


def test_external_promotion_can_force_and_baseline():
    forced = external_train.external_promotion_decision(
        promotion_candidate(0.50, 0.40, 0.60),
        champion_external={"macroF1": 0.70, "perClass": []},
        active_entry={"version": "v1", "holdoutAligned": True},
        rule=seeded_rule(),
        force=True,
    )
    assert forced["promoted"] is True

    baseline = external_train.external_promotion_decision(
        promotion_candidate(0.70, 0.55, 0.60),
        champion_external=None,
        active_entry=None,
        rule=seeded_rule(),
    )
    assert baseline["promoted"] is True
    assert "Baseline established" in baseline["reason"]


def test_external_promotion_requires_feedbackiq_human_test_when_configured():
    rule = {**seeded_rule(), "requireHumanAdjudicatedTest": True}
    decision = external_train.external_promotion_decision(
        promotion_candidate(0.80, 0.62, 0.60),
        champion_external={"macroF1": 0.60, "perClass": []},
        active_entry={"version": "v1", "holdoutAligned": True},
        rule=rule,
    )

    assert decision["promoted"] is False
    assert "human-adjudicated" in decision["reason"]


# ---------------------------------------------------------------------------
# Challenger construction
# ---------------------------------------------------------------------------
def test_external_only_challenger_is_evaluated_on_untouched_test_split(
    isolated_models, monkeypatch, tmp_path
):
    teacher = teacher_examples()
    monkeypatch.setattr(external_train, "_load_teacher_examples", lambda: teacher)
    external = make_external_dataset(tmp_path)

    candidate = external_train.train_external_challenger(
        "external_only",
        external=external,
        tuning=external_train.fixed_tuning(),
    )

    assert candidate.mode == "external_only"
    assert candidate.metrics["trainingMode"] == "external_only"
    assert candidate.metrics["testSize"] == len(external.test)
    assert candidate.metrics["externalEvaluation"]["kind"] == evaluation.EXTERNAL_TEST
    assert candidate.metrics["externalEvaluation"]["support"] == len(external.test)
    assert candidate.metrics["accuracy"] >= 0.5
    assert candidate.metrics["domainEvaluation"]["available"] is True
    assert candidate.metrics["domainEvaluation"]["challenger"] is not None
    assert candidate.result.category_model is not None
    assert candidate.decision["promoted"] is True


def test_combined_challenger_deduplicates_teacher_rows(isolated_models, monkeypatch, tmp_path):
    teacher = teacher_examples()
    monkeypatch.setattr(external_train, "_load_teacher_examples", lambda: teacher)
    external = make_external_dataset(tmp_path)

    candidate = external_train.train_external_challenger(
        "combined",
        external=external,
        tuning=external_train.fixed_tuning(),
    )

    assert candidate.mode == "combined"
    assert candidate.metrics["trainingMode"] == "combined"
    assert candidate.combined_stats is not None
    assert candidate.combined_stats["teacherRows"] > 0
    assert candidate.combined_stats["combinedRows"] > len(external.train)
    assert candidate.metrics["trainSize"] == candidate.combined_stats["combinedRows"]


def test_combined_mode_falls_back_when_no_teacher_labels(isolated_models, monkeypatch, tmp_path):
    monkeypatch.setattr(external_train, "_load_teacher_examples", lambda: [])
    external = make_external_dataset(tmp_path)

    candidate = external_train.train_external_challenger(
        "combined",
        external=external,
        tuning=external_train.fixed_tuning(),
    )

    assert candidate.mode == "external_only"
    assert candidate.combined_stats is None
    assert any("falling back" in warning for warning in candidate.warnings)


# ---------------------------------------------------------------------------
# Registration, counter isolation and rollback
# ---------------------------------------------------------------------------
def test_external_registration_does_not_move_teacher_label_counter_and_can_rollback(
    isolated_models, monkeypatch, tmp_path
):
    teacher = teacher_examples()
    champion_sentiment, champion_category = train._fit_models(teacher)
    train._atomic_dump(champion_sentiment, train.MODEL_PATH)
    train._atomic_dump(champion_category, train.CATEGORY_MODEL_PATH)
    bootstrap_metrics = {
        "available": True,
        "datasetType": "REAL",
        "exampleCount": len(teacher),
        "trainSize": len(teacher) - 20,
        "testSize": 20,
        "accuracy": 0.6,
        "macroF1": 0.6,
        "categoryModel": {"accuracy": 0.5, "macroF1": 0.5},
        "trainedAt": registry.now_iso(),
    }
    state = train.bootstrap_registry(bootstrap_metrics, eligible=len(teacher))
    champion_version = state["activeVersion"]

    state = model_registry.load_registry()
    state["lastEvaluatedLabelCount"] = 900
    model_registry.save_registry(state)

    monkeypatch.setattr(external_train, "_load_teacher_examples", lambda: teacher)
    external = make_external_dataset(tmp_path)
    candidate = external_train.train_external_challenger(
        "external_only",
        external=external,
        tuning=external_train.fixed_tuning(),
    )
    candidate.decision = {
        **candidate.decision,
        "promoted": True,
        "reason": "Test promotion of the external challenger.",
    }

    outcome = external_train.register_external_candidate(candidate)

    state = model_registry.load_registry()
    assert outcome["promoted"] is True
    assert state["activeVersion"] == outcome["version"]
    assert state["lastEvaluatedLabelCount"] == 900
    entry = model_registry.active_entry(state)
    assert entry["externalEvaluation"]["kind"] == evaluation.EXTERNAL_TEST
    assert entry["trainingMode"] == "external_only"
    assert entry["holdoutAligned"] is True

    restored = train.rollback(champion_version)
    assert restored["activeVersion"] == champion_version
    assert train.load_active_models() is not None
