"""Champion/challenger retraining tests.

Covers the acceptance criteria for automatic, gated retraining:

1. no retraining before the threshold,
2. retraining once the threshold is reached,
3. only teacher labels are eligible,
4. duplicate records are counted once,
5. one training job at a time,
6. the champion keeps serving during training,
7. a better challenger is promoted,
8. a worse challenger is rejected,
9. failed training preserves the champion,
10. invalid artifacts cannot be promoted,
11. rollback restores a previous champion,
12. interrupted jobs recover safely on restart,
13. the frozen test set never leaks into training.

The tests use in-memory/temp registry files and a no-op MySQL layer, so they are
fast and repeatable.
"""

from __future__ import annotations

import json

import pytest

from app import evaluation, model_store, registry, train
from app.dataset import Example
from app.train import _promotion_decision

SENTIMENTS = ["POSITIVE", "NEGATIVE", "NEUTRAL"]
CATEGORIES = [
    "AUTHENTICATION",
    "BUG_REPORT",
    "CUSTOMER_SUPPORT",
    "FEATURE_REQUEST",
    "PAYMENT",
]


def sample_examples(count: int = 240) -> list[Example]:
    """Deterministic labelled examples with enough support for every class."""
    examples = []
    for index in range(count):
        sentiment = SENTIMENTS[index % len(SENTIMENTS)]
        category = CATEGORIES[index % len(CATEGORIES)]
        text = (
            f"{sentiment.lower()} feedback number {index} about "
            f"{category.lower().replace('_', ' ')}"
        )
        examples.append(Example(text=text, sentiment=sentiment, category=category))
    return examples


def build_metrics(
    sentiment_f1: float,
    category_f1: float,
    *,
    per_class: list[dict] | None = None,
    promotion_blocked: bool = False,
    human_adjudicated: bool = False,
    sentiment_accuracy: float | None = None,
    category_accuracy: float | None = None,
) -> dict:
    return {
        "macroF1": sentiment_f1,
        "accuracy": sentiment_accuracy if sentiment_accuracy is not None else max(sentiment_f1, 0.65),
        "macroPrecision": sentiment_f1,
        "macroRecall": sentiment_f1,
        "perClass": per_class or [],
        "categoryModel": {
            "macroF1": category_f1,
            "accuracy": category_accuracy if category_accuracy is not None else max(category_f1, 0.55),
            "macroPrecision": category_f1,
            "macroRecall": category_f1,
            "perClass": [],
        },
        "evaluationDataset": {
            "kind": "HUMAN_ADJUDICATED" if human_adjudicated else "TEACHER_HOLDOUT",
            "humanAdjudicated": human_adjudicated,
            "promotionBlocked": promotion_blocked,
            "blockReason": "no reliable frozen evaluation set" if promotion_blocked else None,
        },
    }


RULE = {
    "minSentimentMacroF1": 0.45,
    "minCategoryMacroF1": 0.30,
    "minSentimentAccuracy": 0.55,
    "minCategoryAccuracy": 0.45,
    "maxSentimentF1Drop": 0.01,
    "maxCategoryF1Drop": 0.02,
    "minImprovement": 0.002,
    "guardrailClasses": ["AUTHENTICATION"],
    "maxClassF1Drop": 0.10,
    "guardrailMinSupport": 5,
    "requireHumanAdjudicatedTest": False,
}

ALIGNED_CHAMPION = {"version": "v1", "holdoutAligned": True}


# ---------------------------------------------------------------------------
# 1. Threshold gating
# ---------------------------------------------------------------------------
def test_no_retraining_before_threshold(isolated_models, monkeypatch):
    examples = sample_examples(240)
    state = registry.load_registry()
    state["lastEvaluatedLabelCount"] = 70
    registry.save_registry(state)

    monkeypatch.setattr(train, "eligible_label_count", lambda: 220)
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples[:220], "test", []))

    result = train.run_training_cycle(trigger="scheduled")

    assert result["triggered"] is False
    assert result["newLabels"] == 150
    assert result["nextThreshold"] == 270
    assert "50 more are needed" in result["reason"]
    assert registry.load_registry()["versions"] == []


def test_zero_retraining_below_minimum_dataset(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: 150)
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples[:150], "test", []))

    result = train.run_training_cycle(trigger="scheduled")

    assert result["triggered"] is False
    assert result["newLabels"] == 150
    assert "at least 200" in result["reason"]
    assert registry.load_registry()["versions"] == []


def test_retraining_triggers_after_threshold(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))

    result = train.run_training_cycle(trigger="scheduled")

    assert result["triggered"] is True
    assert result["promoted"] is True
    assert result["smokeTestPassed"] is True
    assert result["activeVersion"] == "v1"
    assert result["metrics"]["evaluationDataset"]["kind"] == evaluation.TEACHER_HOLDOUT
    assert result["metrics"]["evaluationDataset"]["humanAdjudicated"] is False
    assert registry.load_registry()["activeVersion"] == "v1"
    assert registry.load_registry()["lastEvaluatedLabelCount"] == len(examples)
    assert train.load_active_models() is not None


def test_threshold_is_not_reached_again_without_new_labels(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))

    assert train.run_training_cycle(trigger="scheduled")["triggered"] is True
    second = train.run_training_cycle(trigger="scheduled")

    assert second["triggered"] is False
    assert second["newLabels"] == 0
    assert len(registry.load_registry()["versions"]) == 1


# ---------------------------------------------------------------------------
# 3 + 4. Teacher-only labels and de-duplication
# ---------------------------------------------------------------------------
def test_teacher_query_excludes_local_predictions(monkeypatch):
    captured = {}

    class Cursor:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, sql, params=None):
            captured["sql"] = sql

        def fetchall(self):
            return [{"text": "Login is broken", "sentiment": "NEGATIVE", "category": "AUTHENTICATION"}]

    class Connection:
        def cursor(self):
            return Cursor()

        def close(self):
            pass

    monkeypatch.setattr(train.pymysql, "connect", lambda **kwargs: Connection())

    examples = train.real_examples_from_mysql()

    assert len(examples) == 1
    assert "GEMINI" in captured["sql"]
    assert "VERTEX_AI" in captured["sql"]
    assert "LOCAL_ML" not in captured["sql"]
    assert "analysis_provider IN" in captured["sql"]


def test_duplicate_labels_are_counted_once():
    rows = [
        {"text": "Same review", "sentiment": "POSITIVE", "category": "UI_UX"},
        {"text": "Same review", "sentiment": "POSITIVE", "category": "UI_UX"},
        {"text": "Same review", "sentiment": "POSITIVE", "category": "UI_UX"},
        {"text": "Different review", "sentiment": "NEGATIVE", "category": "BUG_REPORT"},
        {"text": "Bad label", "sentiment": "LOCAL_ML", "category": "BUG_REPORT"},
        {"text": "Missing label", "sentiment": "POSITIVE", "category": None},
    ]

    examples = train._examples_from_rows(rows)

    assert len(examples) == 2
    assert {example.text for example in examples} == {"Same review", "Different review"}


# ---------------------------------------------------------------------------
# 5. A single training job at a time
# ---------------------------------------------------------------------------
def test_only_one_training_job_runs_at_a_time(monkeypatch):
    from app import main

    def fail_if_called(**kwargs):
        raise AssertionError("training must not start while a job is running")

    monkeypatch.setattr(main, "run_training_cycle", fail_if_called)

    acquired = main._retrain_lock.acquire(blocking=False)
    assert acquired is True
    try:
        result = main._run_retrain_once(force=False)
    finally:
        main._retrain_lock.release()

    assert result["triggered"] is False
    assert "already in progress" in result["reason"]


def test_final_retrain_status_is_persisted(monkeypatch):
    """The MySQL state row must end on PROMOTED/REJECTED, not the intermediate TRAINING."""
    from app import main

    persisted = []

    monkeypatch.setattr(main, "_state", {})
    monkeypatch.setattr(main.model_store, "persist_state", lambda state: persisted.append(dict(state)))
    monkeypatch.setattr(
        main,
        "_refresh_retrain_counters",
        lambda result=None: {**main._default_retrain_status(), "status": "TRAINING"},
    )
    monkeypatch.setattr(main, "_load_active_models", lambda: None)
    monkeypatch.setattr(
        main,
        "run_training_cycle",
        lambda **kwargs: {
            "triggered": True,
            "promoted": True,
            "version": "v2",
            "activeVersion": "v2",
            "reason": "manual promotion",
            "durationMs": 10,
        },
    )

    result = main._run_retrain_once(force=True)

    assert result["triggered"] is True
    assert persisted, "final retraining state was never persisted"
    assert persisted[-1]["status"] == "PROMOTED"


# ---------------------------------------------------------------------------
# 6. Champion keeps serving while the challenger trains
# ---------------------------------------------------------------------------
def test_champion_remains_available_during_training(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))
    first = train.run_training_cycle(trigger="scheduled")
    assert first["promoted"] is True
    champion_version = first["activeVersion"]

    observations = {}
    original_fit = train._fit_models

    def observing_fit(train_examples):
        observations["champion_loaded"] = train.load_active_models() is not None
        observations["active_version"] = registry.load_registry()["activeVersion"]
        return original_fit(train_examples)

    monkeypatch.setattr(train, "_fit_models", observing_fit)

    second = train.run_training_cycle(trigger="manual", force=True)

    assert second["triggered"] is True
    # The old champion was still loaded and active when fitting started.
    assert observations["champion_loaded"] is True
    assert observations["active_version"] == champion_version
    assert second["activeVersion"] != champion_version


# ---------------------------------------------------------------------------
# 7 + 8. Promotion and rejection decisions
# ---------------------------------------------------------------------------
def test_better_challenger_is_promoted():
    champion = build_metrics(0.60, 0.50)
    challenger = build_metrics(0.65, 0.52)

    decision = _promotion_decision(challenger, champion, ALIGNED_CHAMPION, False, RULE)

    assert decision["promoted"] is True
    assert decision["sentimentMacroF1Delta"] == pytest.approx(0.05, abs=1e-4)
    assert "Promoted" in decision["reason"]


def test_worse_challenger_is_rejected():
    champion = build_metrics(0.60, 0.50)
    challenger = build_metrics(0.55, 0.50)

    decision = _promotion_decision(challenger, champion, ALIGNED_CHAMPION, False, RULE)

    assert decision["promoted"] is False
    assert "regressed" in decision["reason"].lower()
    assert decision["sentimentMacroF1Delta"] < 0


def test_challenger_without_material_improvement_is_rejected():
    champion = build_metrics(0.60, 0.50)
    challenger = build_metrics(0.6005, 0.5005)

    decision = _promotion_decision(challenger, champion, ALIGNED_CHAMPION, False, RULE)

    assert decision["promoted"] is False
    assert "no material improvement" in decision["reason"].lower()


def test_minority_class_guardrail_blocks_promotion():
    champion = build_metrics(
        0.60,
        0.50,
        per_class=[{"label": "AUTHENTICATION", "precision": 0.9, "recall": 0.9, "f1": 0.9, "support": 10}],
    )
    challenger = build_metrics(
        0.66,
        0.53,
        per_class=[{"label": "AUTHENTICATION", "precision": 0.5, "recall": 0.5, "f1": 0.5, "support": 10}],
    )

    decision = _promotion_decision(challenger, champion, ALIGNED_CHAMPION, False, RULE)

    assert decision["promoted"] is False
    assert "AUTHENTICATION" in decision["reason"]


def test_promotion_is_blocked_without_a_reliable_test_set():
    challenger = build_metrics(0.80, 0.70, promotion_blocked=True)

    decision = _promotion_decision(challenger, None, ALIGNED_CHAMPION, False, RULE)

    assert decision["promoted"] is False
    assert "blocked" in decision["reason"].lower()


def test_human_adjudicated_requirement_can_block_promotion():
    challenger = build_metrics(0.80, 0.70)
    rule = {**RULE, "requireHumanAdjudicatedTest": True}

    decision = _promotion_decision(challenger, None, ALIGNED_CHAMPION, False, rule)

    assert decision["promoted"] is False
    assert "human-adjudicated" in decision["reason"].lower()


def test_first_challenger_reestablishes_baseline():
    challenger = build_metrics(0.62, 0.51)

    decision = _promotion_decision(challenger, None, None, False, RULE)

    assert decision["promoted"] is True
    assert "Baseline re-established" in decision["reason"]


# ---------------------------------------------------------------------------
# 9 + 10. Failures never replace the champion
# ---------------------------------------------------------------------------
def test_failed_training_preserves_the_champion(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))
    first = train.run_training_cycle(trigger="scheduled")
    active_before = first["activeVersion"]

    def explode():
        raise RuntimeError("simulated training failure")

    monkeypatch.setattr(train, "_build_candidate", explode)

    result = train.run_training_cycle(trigger="manual", force=True)

    assert result["triggered"] is True
    assert result["promoted"] is False
    assert "simulated training failure" in result["error"]
    assert registry.load_registry()["activeVersion"] == active_before
    assert train.load_active_models() is not None


def test_invalid_artifacts_cannot_be_promoted(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))
    first = train.run_training_cycle(trigger="scheduled")
    active_before = first["activeVersion"]

    monkeypatch.setattr(train, "_validate_artifacts", lambda *args: (False, "corrupt joblib payload"))

    result = train.run_training_cycle(trigger="manual", force=True)

    assert result["promoted"] is False
    assert "smoke test" in result["reason"].lower()
    assert registry.load_registry()["activeVersion"] == active_before
    assert len(registry.load_registry()["versions"]) == 1


# ---------------------------------------------------------------------------
# 11. Rollback
# ---------------------------------------------------------------------------
def test_rollback_restores_previous_champion(isolated_models, monkeypatch):
    examples = sample_examples(240)
    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))
    first = train.run_training_cycle(trigger="scheduled")
    assert first["activeVersion"] == "v1"

    second = train.run_training_cycle(trigger="manual", force=True)
    assert second["activeVersion"] == "v2"
    assert train.load_active_models() is not None

    outcome = train.rollback("v1")

    assert outcome["activeVersion"] == "v1"
    state = registry.load_registry()
    assert state["activeVersion"] == "v1"
    entries = {entry["version"]: entry for entry in state["versions"]}
    assert entries["v1"]["status"] == "ACTIVE"
    assert entries["v2"]["status"] == "SUPERSEDED"
    assert train.load_active_models() is not None

    # The newer version can still be restored.
    again = train.rollback("v2")
    assert again["activeVersion"] == "v2"


def test_rollback_rejects_missing_artifacts(isolated_models):
    registry.save_registry(
        {
            "schemaVersion": 1,
            "activeVersion": None,
            "lastEvaluatedLabelCount": 0,
            "retrainThreshold": 200,
            "versions": [
                {"version": "v1", "status": "SUPERSEDED", "promoted": True},
            ],
        }
    )

    with pytest.raises(ValueError, match="no loadable artifacts"):
        train.rollback("v1")


# ---------------------------------------------------------------------------
# 12. Restart recovery
# ---------------------------------------------------------------------------
def test_interrupted_jobs_recover_after_restart(monkeypatch):
    executed = []

    class Cursor:
        rowcount = 1

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, sql, params=None):
            executed.append(sql)

        def fetchone(self):
            return None

    class Connection:
        def cursor(self):
            return Cursor()

        def close(self):
            pass

    monkeypatch.setattr(model_store, "ensure_schema", lambda: True)
    monkeypatch.setattr(model_store, "_connect", lambda: Connection())

    recovered = model_store.recover_interrupted_jobs()

    assert recovered == 1
    assert any("INTERRUPTED" in statement for statement in executed)
    # Recovery never edits model versions or the active model.
    assert not any("ml_model_versions" in statement for statement in executed)


# ---------------------------------------------------------------------------
# 13. Leakage
# ---------------------------------------------------------------------------
def test_frozen_holdout_never_leaks_into_training(tmp_path, monkeypatch):
    monkeypatch.setenv("ML_HUMAN_TEST_SET_PATH", str(tmp_path / "none.jsonl"))
    monkeypatch.setenv("ML_MIN_TEST_SAMPLES", "10")
    monkeypatch.setenv("ML_HOLDOUT_PERCENT", "20")

    examples = sample_examples(240)
    train_examples, eval_set, _ = evaluation.build_training_split(examples)

    train_keys = {evaluation.example_key(example) for example in train_examples}
    eval_keys = {evaluation.example_key(example) for example in eval_set.examples}

    assert eval_set.kind == evaluation.TEACHER_HOLDOUT
    assert eval_set.human_adjudicated is False
    assert len(eval_set.examples) >= 10
    assert not (train_keys & eval_keys)
    assert eval_set.fingerprint == evaluation.fingerprint(eval_set.examples)


def test_human_test_set_is_excluded_from_training(tmp_path, monkeypatch):
    human_path = tmp_path / "human.jsonl"
    human = [Example(text=f"human held out review {i}", sentiment="NEUTRAL", category="OTHER") for i in range(12)]
    human_path.write_text(
        "\n".join(
            json.dumps({"text": example.text, "sentiment": example.sentiment, "category": example.category})
            for example in human
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("ML_HUMAN_TEST_SET_PATH", str(human_path))
    monkeypatch.setenv("ML_MIN_TEST_SAMPLES", "10")

    examples = sample_examples(240) + human
    train_examples, eval_set, warnings = evaluation.build_training_split(examples)

    assert eval_set.kind == evaluation.HUMAN_ADJUDICATED
    assert eval_set.human_adjudicated is True
    train_keys = {evaluation.example_key(example) for example in train_examples}
    human_keys = {evaluation.example_key(example) for example in human}
    assert not (train_keys & human_keys)
    assert warnings == []


def test_holdout_assignment_is_deterministic():
    examples = sample_examples(100)
    first = {evaluation.example_key(example): evaluation.bucket(example) for example in examples}
    second = {evaluation.example_key(example): evaluation.bucket(example) for example in examples}
    assert first == second


# ---------------------------------------------------------------------------
# Registry behaviour
# ---------------------------------------------------------------------------
def test_registry_version_ids_are_monotonic(isolated_models):
    state = registry.load_registry()
    assert registry.next_version_id(state) == "v1"
    state["versions"].append({"version": "v1"})
    state["versions"].append({"version": "v7"})
    assert registry.next_version_id(state) == "v8"


def test_bootstrap_freezes_existing_artifacts_for_rollback(isolated_models, monkeypatch):
    examples = sample_examples(240)
    sentiment, category = train._fit_models(examples)
    train._atomic_dump(sentiment, train.MODEL_PATH)
    train._atomic_dump(category, train.CATEGORY_MODEL_PATH)

    metrics = {
        "available": True,
        "datasetType": "REAL",
        "exampleCount": len(examples),
        "trainSize": 200,
        "testSize": 40,
        "accuracy": 0.6,
        "macroF1": 0.6,
        "categoryModel": {"accuracy": 0.5, "macroF1": 0.5},
        "trainedAt": registry.now_iso(),
    }

    state = train.bootstrap_registry(metrics, eligible=len(examples))
    version = state["activeVersion"]
    directory = registry.version_dir(version)
    assert (directory / "sentiment_model.joblib").exists()
    assert (directory / "category_model.joblib").exists()
    assert (directory / "metrics.json").exists()

    monkeypatch.setattr(train, "eligible_label_count", lambda: len(examples))
    monkeypatch.setattr(train, "_load_real_examples", lambda: (examples, "test", []))
    promoted = train.run_training_cycle(trigger="manual", force=True)
    assert promoted["activeVersion"] != version

    restored = train.rollback(version)
    assert restored["activeVersion"] == version
    assert train.load_active_models() is not None


# ---------------------------------------------------------------------------
# MySQL persistence shape
# ---------------------------------------------------------------------------
def test_record_version_sql_matches_its_parameters(monkeypatch):
    """Regression test: the INSERT must have exactly one placeholder per value.

    A mismatch here fails silently in production (the exception is caught and
    logged), leaving the version registry file correct while MySQL stays empty.
    """
    captured = {}

    class Cursor:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, sql, params=None):
            captured["sql"] = sql
            captured["params"] = params

    class Connection:
        def cursor(self):
            return Cursor()

        def close(self):
            pass

    monkeypatch.setattr(model_store, "ensure_schema", lambda: True)
    monkeypatch.setattr(model_store, "_connect", lambda: Connection())

    entry = {
        "version": "v1",
        "status": "ACTIVE",
        "trainedAt": registry.now_iso(),
        "createdAt": registry.now_iso(),
        "datasetType": "REAL",
        "dataSource": "mysql.feedback",
        "exampleCount": 240,
        "trainingRecords": 200,
        "testRecords": 40,
        "evaluatedLabelCount": 240,
        "artifactDir": "versions/v1",
        "promotion": {"promoted": True, "reason": "test", "previousVersion": None},
    }
    metrics = {
        "accuracy": 0.6,
        "macroPrecision": 0.6,
        "macroRecall": 0.6,
        "macroF1": 0.6,
        "categoryModel": {"accuracy": 0.5, "macroPrecision": 0.5, "macroRecall": 0.5, "macroF1": 0.5},
        "evaluationDataset": {"kind": "TEACHER_HOLDOUT", "humanAdjudicated": False},
    }

    model_store.record_version(entry, metrics, new_labels=0, training_duration_ms=1)

    assert "INSERT INTO ml_model_versions" in captured["sql"]
    assert captured["sql"].count("%s") == len(captured["params"])
