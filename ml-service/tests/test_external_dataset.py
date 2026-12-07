"""External sentiment dataset ingestion tests.

All fixtures are tiny and local; no network access is required.
"""

from __future__ import annotations

from app.dataset import Example
from app.external_dataset import (
    ExternalExample,
    combine_external_with_teacher,
    prepare_external_dataset,
)


def fixture_splits() -> dict[str, list[dict]]:
    train = [
        {"sentence": "Loved the fast support team", "label": "positive", "source": "sst_local"},
        {"sentence": "Loved the fast support team", "label": "positive", "source": "sst_local"},
        {"sentence": "The app crashes constantly", "label": "negative", "source": "dynasent_r1"},
        {"sentence": "It is fine nothing special", "label": "neutral", "source": "dynasent_r2"},
        {"sentence": "Conflicting review text", "label": "positive", "source": "sst_local"},
        {"sentence": "Conflicting review text", "label": "negative", "source": "dynasent_r1"},
        {"sentence": "   ", "label": "positive", "source": "sst_local"},
        {"sentence": "Bad label text", "label": "mixed", "source": "sst_local"},
        {"sentence": "one", "label": "positive", "source": "sst_local"},
        {"sentence": "Shared leakage sentence", "label": "positive", "source": "sst_local"},
    ]
    validation = [
        {"sentence": "Validation only text here", "label": "neutral", "source": "sst_local"},
        {"sentence": "Shared leakage sentence", "label": "positive", "source": "sst_local"},
        {"sentence": "Validation duplicate text", "label": "neutral", "source": "dynasent_r1"},
    ]
    test = [
        {"sentence": "Shared leakage sentence", "label": "positive", "source": "sst_local"},
        {"sentence": "Unseen test sentence here", "label": "negative", "source": "sst_local"},
        {"sentence": "Unseen neutral test sentence", "label": "neutral", "source": "dynasent_r1"},
        {"sentence": "Validation duplicate text", "label": "neutral", "source": "dynasent_r2"},
    ]
    return {"train": train, "validation": validation, "test": test}


def test_validation_mapping_dedup_and_leakage(tmp_path):
    splits = fixture_splits()
    dataset = prepare_external_dataset(
        dataset_id_value="fixture/sentiment",
        revision="test-revision",
        raw_splits=splits,
        expected={name: len(rows) for name, rows in splits.items()},
        cache_directory=tmp_path,
        min_word_count=2,
        max_word_count=100,
    )

    assert len(dataset.train) == 4
    assert len(dataset.validation) == 2
    assert len(dataset.test) == 2
    assert {example.sentiment for example in dataset.train} <= {
        "NEGATIVE",
        "NEUTRAL",
        "POSITIVE",
    }
    assert all(example.sentiment == example.sentiment.upper() for example in dataset.train)

    train_report = dataset.manifest["splits"]["train"]
    assert train_report["rawCount"] == 10
    assert train_report["usableCount"] == 4
    assert train_report["droppedMissingText"] == 1
    assert train_report["droppedInvalidLabel"] == 1
    assert train_report["droppedTooShort"] == 1
    assert train_report["droppedDuplicates"] == 1
    assert train_report["droppedConflictingLabels"] == 2

    validation_report = dataset.manifest["splits"]["validation"]
    assert validation_report["droppedCrossSplitLeakage"] == 1
    test_report = dataset.manifest["splits"]["test"]
    assert test_report["droppedCrossSplitLeakage"] == 2

    assert dataset.manifest["dedup"]["conflictingLabelRecordsRemoved"] >= 2
    assert dataset.manifest["preprocessing"]["splitPolicy"].startswith("Validation/test rows")


def test_manifest_records_provenance_and_licence(tmp_path):
    splits = fixture_splits()
    dataset = prepare_external_dataset(
        dataset_id_value="fixture/sentiment",
        revision="test-revision",
        raw_splits=splits,
        expected={name: len(rows) for name, rows in splits.items()},
        cache_directory=tmp_path,
        min_word_count=2,
        max_word_count=100,
    )

    manifest = dataset.manifest
    assert manifest["dataset"]["id"] == "fixture/sentiment"
    assert manifest["dataset"]["revision"] == "test-revision"
    assert manifest["dataset"]["license"] == "MIT"
    assert manifest["dataset"]["categoriesUsed"] is False
    assert manifest["dataset"]["labelMapping"]["0"] == "NEGATIVE"
    assert manifest["dataset"]["labelMapping"]["2"] == "POSITIVE"
    assert manifest["rawCounts"] == {"train": 10, "validation": 3, "test": 4}
    assert manifest["usableCounts"] == {"train": 4, "validation": 2, "test": 2}
    assert all("sha256" in item for item in manifest["files"].values())


def test_cached_manifest_is_reused(tmp_path):
    splits = fixture_splits()
    first = prepare_external_dataset(
        dataset_id_value="fixture/sentiment",
        revision="test-revision",
        raw_splits=splits,
        expected={name: len(rows) for name, rows in splits.items()},
        cache_directory=tmp_path,
        min_word_count=2,
        max_word_count=100,
    )
    second = prepare_external_dataset(
        dataset_id_value="fixture/sentiment",
        revision="test-revision",
        cache_directory=tmp_path,
    )

    assert len(second.train) == len(first.train)
    assert len(second.validation) == len(first.validation)
    assert len(second.test) == len(first.test)
    assert second.manifest["dataset"]["id"] == "fixture/sentiment"


def test_combine_external_with_teacher_prefers_external_and_drops_conflicts():
    external = [
        ExternalExample(text="Shared review", sentiment="POSITIVE", source="sst_local"),
        ExternalExample(text="External only", sentiment="NEGATIVE", source="dynasent_r1"),
    ]
    teacher = [
        Example(text="Shared review", sentiment="POSITIVE", category="UI_UX"),
        Example(text="Teacher only", sentiment="NEUTRAL", category="BUG_REPORT"),
        Example(text="External only", sentiment="POSITIVE", category="PAYMENT"),
    ]

    combined, stats = combine_external_with_teacher(external, teacher)

    assert stats["externalRows"] == 2
    assert stats["teacherRows"] == 3
    assert stats["teacherDuplicatesDropped"] == 1
    assert stats["teacherConflictingLabelsDropped"] == 1
    assert stats["combinedRows"] == len(combined) == 3
    by_text = {example.text: example.sentiment for example in combined}
    assert by_text["Shared review"] == "POSITIVE"
    assert by_text["External only"] == "NEGATIVE"
    assert by_text["Teacher only"] == "NEUTRAL"
