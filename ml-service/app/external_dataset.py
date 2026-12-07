"""External sentiment dataset ingestion with provenance and de-duplication.

The FeedbackIQ teacher/student pipeline normally trains only on Gemini or Vertex
AI teacher labels stored in MySQL. This module adds an *explicit* external data
path so a public sentiment dataset can be used for sentiment classification
without silently mixing it with teacher labels.

Design rules
------------
* The external dataset is downloaded with the Hugging Face ``datasets`` library.
* Every split is validated before use: missing text, unsupported labels, empty
  or excessively long text, duplicate reviews and conflicting labels.
* De-duplication is done on a normalised text key (Unicode NFKC, lower-case,
  whitespace collapsed). Validation/test rows that also occur in the training
  split are removed so the external test set never leaks into training.
* The processed splits and a full manifest are written to disk. The manifest
  records the dataset id, pinned revision, licence, source datasets, record
  counts, label distributions and de-duplication statistics.
* Nothing in this module writes to the model registry. It only prepares data.

The default dataset is ``jbeno/sentiment_merged`` (SST-3 + DynaSent R1/R2).
FeedbackIQ originally requested ``IberaSoft/ecommerce-reviews-sentiment``, but
that repository contains no data files (see
``docs/IBERASOFT_DATASET_INTEGRATION.md``). The substitute was approved by the
project owner and is recorded in the manifest and model metadata.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Mapping

BASE_DIR = Path(__file__).resolve().parent.parent

DEFAULT_DATASET_ID = "jbeno/sentiment_merged"
# Pinned repository revision, looked up with huggingface_hub.dataset_info on
# 2026-12-06. Pinning keeps the prepared data reproducible even if the author
# updates the repository later.
DEFAULT_DATASET_REVISION = "c99331285986955c4ed0729f3bc80e5b0d00cb06"
DEFAULT_CACHE_DIR = BASE_DIR / "data" / "external"

DEFAULT_EXPECTED_COUNTS = {
    "train": 102097,
    "validation": 5421,
    "test": 6530,
}

SPLIT_NAMES = ("train", "validation", "test")
SPLIT_ALIASES = {
    "train": "train",
    "validation": "validation",
    "val": "validation",
    "validate": "validation",
    "test": "test",
}

# The source dataset uses lower-case labels. Numeric aliases are accepted so a
# caller can also provide the dataset used in the original IberaSoft request
# (0/1/2). FeedbackIQ's label vocabulary is upper-case.
LABEL_MAP = {
    "negative": "NEGATIVE",
    "neutral": "NEUTRAL",
    "positive": "POSITIVE",
    "0": "NEGATIVE",
    "1": "NEUTRAL",
    "2": "POSITIVE",
}

DEFAULT_ATTRIBUTION = (
    '"Sentiment Merged (SST-3, DynaSent R1, R2)" by Jim Beno, '
    "available at https://huggingface.co/datasets/jbeno/sentiment_merged. "
    "The merged dataset is released under the MIT licence. Its sources are "
    "the Stanford Sentiment Treebank (Apache-2.0) and DynaSent Rounds 1 and 2 "
    "(CC BY 4.0)."
)

DEFAULT_CITATION = (
    "@article{beno-2024-electragpt, title={ELECTRA and GPT-4o: Cost-Effective "
    "Partners for Sentiment Analysis}, author={James P. Beno}, journal={arXiv "
    "preprint arXiv:2501.00062}, year={2024}, eprint={2501.00062}}"
)

DEFAULT_SOURCE_DATASETS = [
    "SST-3 (Stanford Sentiment Treebank, Apache-2.0)",
    "DynaSent Round 1 (CC BY 4.0)",
    "DynaSent Round 2 (CC BY 4.0)",
]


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


def dataset_id() -> str:
    return os.getenv("ML_EXTERNAL_DATASET_ID", DEFAULT_DATASET_ID).strip() or DEFAULT_DATASET_ID


def dataset_revision() -> str | None:
    value = os.getenv("ML_EXTERNAL_DATASET_REVISION", DEFAULT_DATASET_REVISION).strip()
    return value or None


def cache_dir() -> Path:
    configured = os.getenv("ML_EXTERNAL_DATASET_CACHE_DIR", "").strip()
    return Path(configured) if configured else DEFAULT_CACHE_DIR


def min_words() -> int:
    return max(1, _env_int("ML_EXTERNAL_MIN_WORDS", 1))


def max_words() -> int:
    return max(1, _env_int("ML_EXTERNAL_MAX_WORDS", 512))


def allow_count_mismatch() -> bool:
    return _env_bool("ML_EXTERNAL_ALLOW_COUNT_MISMATCH", False)


def expected_counts() -> dict[str, int]:
    raw = os.getenv("ML_EXTERNAL_EXPECTED_COUNTS", "").strip()
    if raw:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                return {str(k): int(v) for k, v in parsed.items()}
        except (TypeError, ValueError, json.JSONDecodeError):
            pass
    return dict(DEFAULT_EXPECTED_COUNTS)


def dataset_license() -> str:
    return os.getenv("ML_EXTERNAL_DATASET_LICENSE", "MIT").strip() or "MIT"


def dataset_attribution() -> str:
    return os.getenv("ML_EXTERNAL_DATASET_ATTRIBUTION", DEFAULT_ATTRIBUTION).strip() or DEFAULT_ATTRIBUTION


def dataset_source_datasets() -> list[str]:
    raw = os.getenv("ML_EXTERNAL_DATASET_SOURCES", "").strip()
    if raw:
        return [item.strip() for item in raw.split("|") if item.strip()]
    return list(DEFAULT_SOURCE_DATASETS)


def dataset_citation() -> str:
    return os.getenv("ML_EXTERNAL_DATASET_CITATION", DEFAULT_CITATION).strip() or DEFAULT_CITATION


@dataclass(frozen=True)
class ExternalExample:
    """One external sentiment record.

    ``source`` is the original dataset provenance (``dynasent_r1``,
    ``dynasent_r2`` or ``sst_local``). It is never mapped to a FeedbackIQ
    category; external data is sentiment-only.
    """

    text: str
    sentiment: str
    source: str | None = None


@dataclass
class SplitReport:
    name: str
    raw_count: int = 0
    usable_count: int = 0
    dropped_missing_text: int = 0
    dropped_invalid_label: int = 0
    dropped_too_short: int = 0
    dropped_too_long: int = 0
    dropped_duplicates: int = 0
    dropped_conflicting_labels: int = 0
    dropped_cross_split_leakage: int = 0
    label_distribution: dict[str, int] = field(default_factory=dict)
    source_distribution: dict[str, int] = field(default_factory=dict)
    word_count: dict[str, Any] = field(default_factory=dict)
    char_count: dict[str, Any] = field(default_factory=dict)
    fingerprint: str = "empty"

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "rawCount": self.raw_count,
            "usableCount": self.usable_count,
            "droppedMissingText": self.dropped_missing_text,
            "droppedInvalidLabel": self.dropped_invalid_label,
            "droppedTooShort": self.dropped_too_short,
            "droppedTooLong": self.dropped_too_long,
            "droppedDuplicates": self.dropped_duplicates,
            "droppedConflictingLabels": self.dropped_conflicting_labels,
            "droppedCrossSplitLeakage": self.dropped_cross_split_leakage,
            "labelDistribution": dict(sorted(self.label_distribution.items())),
            "sourceDistribution": dict(sorted(self.source_distribution.items())),
            "wordCount": self.word_count,
            "charCount": self.char_count,
            "fingerprint": self.fingerprint,
        }


@dataclass
class ExternalDataset:
    dataset_id: str
    revision: str | None
    license: str
    source_datasets: list[str]
    attribution: str
    citation: str
    train: list[ExternalExample]
    validation: list[ExternalExample]
    test: list[ExternalExample]
    manifest: dict
    manifest_path: Path

    def split(self, name: str) -> list[ExternalExample]:
        key = SPLIT_ALIASES.get(str(name).strip().lower(), str(name).strip().lower())
        if key == "train":
            return self.train
        if key == "validation":
            return self.validation
        if key == "test":
            return self.test
        raise KeyError(f"Unknown split: {name}")

    def summary(self) -> dict:
        return {
            "id": self.dataset_id,
            "revision": self.revision,
            "license": self.license,
            "sourceDatasets": list(self.source_datasets),
            "attribution": self.attribution,
            "citation": self.citation,
            "counts": {
                "train": len(self.train),
                "validation": len(self.validation),
                "test": len(self.test),
                "total": len(self.train) + len(self.validation) + len(self.test),
            },
            "manifestPath": str(self.manifest_path),
            "manifest": self.manifest,
        }


def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    value = unicodedata.normalize("NFKC", value)
    value = value.replace("\u00a0", " ")
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def _dedup_key(text: str) -> str:
    return _clean_text(text).lower()


def _word_count(text: str) -> int:
    return len(re.findall(r"\S+", text))


def _extract_text(row: Mapping[str, Any]) -> Any:
    for key in ("sentence", "text", "review", "content"):
        if key in row:
            return row.get(key)
    return None


def _extract_label(row: Mapping[str, Any]) -> Any:
    for key in ("label", "sentiment", "target"):
        if key in row:
            return row.get(key)
    return None


def _extract_source(row: Mapping[str, Any]) -> str | None:
    for key in ("source", "platform", "dataset"):
        value = row.get(key)
        if value is not None and str(value).strip():
            return str(value).strip()
    return None


def _map_label(value: Any) -> str | None:
    if value is None:
        return None
    key = str(value).strip().lower()
    return LABEL_MAP.get(key)


def fingerprint(examples: Iterable[ExternalExample]) -> str:
    digest = hashlib.sha256()
    keys = sorted({_dedup_key(example.text) + "\u241f" + example.sentiment for example in examples})
    for key in keys:
        digest.update(key.encode("utf-8"))
        digest.update(b"\n")
    return digest.hexdigest()[:16] if keys else "empty"


def _distribution_counter(values: Iterable[str]) -> dict[str, int]:
    return {key: int(value) for key, value in sorted(Counter(values).items())}


def _numeric_stats(values: list[int]) -> dict[str, Any]:
    if not values:
        return {"min": 0, "p50": 0, "mean": 0.0, "p95": 0, "max": 0, "count": 0}
    ordered = sorted(values)
    count = len(ordered)
    return {
        "min": int(ordered[0]),
        "p50": float(ordered[count // 2]),
        "mean": round(float(sum(ordered) / count), 2),
        "p95": float(ordered[min(count - 1, int(count * 0.95))]),
        "max": int(ordered[-1]),
        "count": count,
    }


def _safe_name(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", value).strip("_") or "dataset"


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _load_raw_splits(dataset_id_value: str, revision: str | None) -> dict[str, list[dict]]:
    """Download the dataset with Hugging Face Datasets and return plain rows."""
    try:
        from datasets import load_dataset  # imported lazily; optional dependency
    except Exception as exc:  # pragma: no cover - exercised only on missing install
        raise RuntimeError(
            "The Hugging Face 'datasets' package is required for external dataset "
            "training. Install it with: pip install datasets==3.6.0"
        ) from exc

    load_kwargs: dict[str, Any] = {}
    if revision:
        load_kwargs["revision"] = revision
    try:
        dataset = load_dataset(dataset_id_value, **load_kwargs)
    except Exception as exc:
        raise RuntimeError(
            f"Could not download external dataset {dataset_id_value!r} "
            f"(revision {revision or 'default'}): {exc}"
        ) from exc

    splits: dict[str, list[dict]] = {}
    for name in SPLIT_NAMES:
        if name not in dataset:
            raise RuntimeError(
                f"External dataset {dataset_id_value!r} has no {name!r} split. "
                f"Available splits: {list(dataset.keys())}"
            )
        splits[name] = [dict(row) for row in dataset[name]]
    return splits


def _process_splits(
    raw_splits: Mapping[str, Iterable[Mapping[str, Any]]],
    *,
    min_word_count: int,
    max_word_count: int,
) -> tuple[dict[str, list[ExternalExample]], dict[str, SplitReport], dict[str, Any]]:
    """Validate, map labels, de-duplicate and remove cross-split leakage."""
    kept: dict[str, list[ExternalExample]] = {}
    reports: dict[str, SplitReport] = {}

    for split_name in SPLIT_NAMES:
        rows = list(raw_splits.get(split_name, []))
        report = SplitReport(name=split_name, raw_count=len(rows))
        groups: dict[str, list[ExternalExample]] = defaultdict(list)

        for row in rows:
            text = _clean_text(_extract_text(row))
            sentiment = _map_label(_extract_label(row))
            source = _extract_source(row)

            if not text:
                report.dropped_missing_text += 1
                continue
            if sentiment is None:
                report.dropped_invalid_label += 1
                continue
            words = _word_count(text)
            if words < min_word_count:
                report.dropped_too_short += 1
                continue
            if words > max_word_count:
                report.dropped_too_long += 1
                continue

            groups[_dedup_key(text)].append(
                ExternalExample(text=text, sentiment=sentiment, source=source)
            )

        clean_examples: list[ExternalExample] = []
        for key, items in groups.items():
            labels = {item.sentiment for item in items}
            if len(labels) > 1:
                report.dropped_conflicting_labels += len(items)
                continue
            clean_examples.append(items[0])
            report.dropped_duplicates += max(0, len(items) - 1)

        kept[split_name] = clean_examples
        reports[split_name] = report

    # Conflicting labels across splits (the same review text labelled differently
    # in train and test) are unsafe for supervised evaluation. Remove them all.
    global_labels: dict[str, set[str]] = defaultdict(set)
    for split_name, examples in kept.items():
        for example in examples:
            global_labels[_dedup_key(example.text)].add(example.sentiment)
    cross_conflicts = {key for key, labels in global_labels.items() if len(labels) > 1}
    if cross_conflicts:
        for split_name, examples in kept.items():
            kept_examples = [example for example in examples if _dedup_key(example.text) not in cross_conflicts]
            removed = len(examples) - len(kept_examples)
            if removed:
                reports[split_name].dropped_conflicting_labels += removed
            kept[split_name] = kept_examples

    # Remove validation/test rows whose text is already in the training split.
    train_keys = {_dedup_key(example.text) for example in kept["train"]}
    for split_name in ("validation", "test"):
        examples = kept[split_name]
        filtered = [example for example in examples if _dedup_key(example.text) not in train_keys]
        removed = len(examples) - len(filtered)
        if removed:
            reports[split_name].dropped_cross_split_leakage += removed
        kept[split_name] = filtered

    # Remove test rows that duplicate a validation row.
    validation_keys = {_dedup_key(example.text) for example in kept["validation"]}
    examples = kept["test"]
    filtered = [example for example in examples if _dedup_key(example.text) not in validation_keys]
    removed = len(examples) - len(filtered)
    if removed:
        reports["test"].dropped_cross_split_leakage += removed
    kept["test"] = filtered

    for split_name, examples in kept.items():
        report = reports[split_name]
        report.usable_count = len(examples)
        report.label_distribution = _distribution_counter(example.sentiment for example in examples)
        report.source_distribution = _distribution_counter(
            example.source or "unknown" for example in examples
        )
        report.word_count = _numeric_stats([_word_count(example.text) for example in examples])
        report.char_count = _numeric_stats([len(example.text) for example in examples])
        report.fingerprint = fingerprint(examples)

    dedup = {
        "normalization": "Unicode NFKC, lower-case, collapsed whitespace",
        "withinSplitDuplicatesRemoved": sum(
            report.dropped_duplicates for report in reports.values()
        ),
        "conflictingLabelRecordsRemoved": sum(
            report.dropped_conflicting_labels for report in reports.values()
        ),
        "crossSplitLeakageRemoved": sum(
            report.dropped_cross_split_leakage for report in reports.values()
        ),
        "crossSplitConflictTexts": len(cross_conflicts),
        "trainValidationOverlapRemoved": reports["validation"].dropped_cross_split_leakage,
        "trainTestOverlapRemoved": reports["test"].dropped_cross_split_leakage,
    }
    return kept, reports, dedup


def _read_jsonl(path: Path) -> list[ExternalExample]:
    examples: list[ExternalExample] = []
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            payload = json.loads(line)
            sentiment = _map_label(payload.get("sentiment"))
            if sentiment is None:
                continue
            examples.append(
                ExternalExample(
                    text=_clean_text(payload.get("text")),
                    sentiment=sentiment,
                    source=payload.get("source"),
                )
            )
    return examples


def _write_jsonl(path: Path, examples: Iterable[ExternalExample]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    with temporary.open("w", encoding="utf-8") as handle:
        for example in examples:
            handle.write(
                json.dumps(
                    {
                        "text": example.text,
                        "sentiment": example.sentiment,
                        "source": example.source,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )
    os.replace(temporary, path)


def _write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(temporary, path)


def prepare_external_dataset(
    *,
    dataset_id_value: str | None = None,
    revision: str | None = None,
    raw_splits: Mapping[str, Iterable[Mapping[str, Any]]] | None = None,
    expected: Mapping[str, int] | None = None,
    cache_directory: str | Path | None = None,
    force: bool = False,
    min_word_count: int | None = None,
    max_word_count: int | None = None,
) -> ExternalDataset:
    """Download (or use provided) raw splits and persist a validated dataset.

    ``raw_splits`` is primarily for tests and offline use. When omitted the
    dataset is downloaded from the Hugging Face Hub.
    """
    dataset_id_value = (dataset_id_value or dataset_id()).strip()
    revision = revision if revision is not None else dataset_revision()
    cache_root = Path(cache_directory) if cache_directory else cache_dir()
    dataset_cache = cache_root / _safe_name(dataset_id_value)
    manifest_path = dataset_cache / "manifest.json"
    expected_counts_value = dict(expected) if expected is not None else expected_counts()
    min_word_count = min_words() if min_word_count is None else max(1, int(min_word_count))
    max_word_count = max_words() if max_word_count is None else max(1, int(max_word_count))

    if not force and raw_splits is None and manifest_path.exists():
        try:
            cached_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            cached_dataset = cached_manifest.get("dataset") or {}
            same_id = cached_dataset.get("id") == dataset_id_value
            same_revision = revision is None or cached_dataset.get("revision") == revision
            if same_id and same_revision:
                train = _read_jsonl(dataset_cache / "train.jsonl")
                validation = _read_jsonl(dataset_cache / "validation.jsonl")
                test = _read_jsonl(dataset_cache / "test.jsonl")
                return ExternalDataset(
                    dataset_id=dataset_id_value,
                    revision=cached_dataset.get("revision"),
                    license=cached_dataset.get("license", dataset_license()),
                    source_datasets=list(cached_dataset.get("sourceDatasets") or dataset_source_datasets()),
                    attribution=cached_dataset.get("attribution", dataset_attribution()),
                    citation=cached_dataset.get("citation", dataset_citation()),
                    train=train,
                    validation=validation,
                    test=test,
                    manifest=cached_manifest,
                    manifest_path=manifest_path,
                )
        except (OSError, json.JSONDecodeError, KeyError):
            # Fall through to a fresh download.
            pass

    if raw_splits is None:
        raw_splits = _load_raw_splits(dataset_id_value, revision)

    raw_counts = {name: len(list(raw_splits.get(name, []))) for name in SPLIT_NAMES}
    mismatches = {
        name: {"expected": int(expected_counts_value.get(name, 0)), "actual": raw_counts[name]}
        for name in SPLIT_NAMES
        if name in expected_counts_value and int(expected_counts_value[name]) != raw_counts[name]
    }
    if mismatches and not allow_count_mismatch():
        details = ", ".join(
            f"{name}: expected {item['expected']}, got {item['actual']}"
            for name, item in mismatches.items()
        )
        raise ValueError(
            "External dataset record counts differ from the pinned expectations "
            f"({details}). Set ML_EXTERNAL_ALLOW_COUNT_MISMATCH=true only after "
            "reviewing the change."
        )

    kept, reports, dedup = _process_splits(
        raw_splits,
        min_word_count=min_word_count,
        max_word_count=max_word_count,
    )

    dataset_cache.mkdir(parents=True, exist_ok=True)
    for name in SPLIT_NAMES:
        _write_jsonl(dataset_cache / f"{name}.jsonl", kept[name])

    manifest = {
        "schemaVersion": 1,
        "dataset": {
            "id": dataset_id_value,
            "revision": revision,
            "license": dataset_license(),
            "licenseScope": (
                "The merged dataset card declares MIT. Its upstream sources are "
                "SST-3 (Apache-2.0) and DynaSent R1/R2 (CC BY 4.0); retain their "
                "attribution when redistributing."
            ),
            "sourceDatasets": dataset_source_datasets(),
            "attribution": dataset_attribution(),
            "citation": dataset_citation(),
            "task": "3-way sentiment classification (negative / neutral / positive)",
            "labelMapping": {
                "negative": "NEGATIVE",
                "neutral": "NEUTRAL",
                "positive": "POSITIVE",
                "0": "NEGATIVE",
                "1": "NEUTRAL",
                "2": "POSITIVE",
            },
            "categoriesUsed": False,
        },
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "expectedCounts": dict(expected_counts_value),
        "rawCounts": raw_counts,
        "countMismatches": mismatches,
        "usableCounts": {name: len(kept[name]) for name in SPLIT_NAMES},
        "dedup": dedup,
        "preprocessing": {
            "minWords": min_word_count,
            "maxWords": max_word_count,
            "textNormalization": "Unicode NFKC, whitespace collapsed, stripped",
            "duplicateKey": "lower-cased normalised text",
            "splitPolicy": (
                "Validation/test rows whose normalised text occurs in train are removed; "
                "test rows duplicated in validation are removed; conflicting labels are removed."
            ),
        },
        "splits": {name: reports[name].to_dict() for name in SPLIT_NAMES},
        "files": {
            name: {
                "path": str(dataset_cache / f"{name}.jsonl"),
                "sha256": _sha256_file(dataset_cache / f"{name}.jsonl"),
            }
            for name in SPLIT_NAMES
        },
    }
    _write_json(manifest_path, manifest)

    return ExternalDataset(
        dataset_id=dataset_id_value,
        revision=revision,
        license=manifest["dataset"]["license"],
        source_datasets=list(manifest["dataset"]["sourceDatasets"]),
        attribution=manifest["dataset"]["attribution"],
        citation=manifest["dataset"]["citation"],
        train=kept["train"],
        validation=kept["validation"],
        test=kept["test"],
        manifest=manifest,
        manifest_path=manifest_path,
    )


def load_external_dataset(force: bool = False) -> ExternalDataset:
    """Load the configured external dataset, using the on-disk manifest cache."""
    return prepare_external_dataset(force=force)


def combine_external_with_teacher(
    external_examples: Iterable[ExternalExample],
    teacher_examples: Iterable[Any],
) -> tuple[list[ExternalExample], dict[str, Any]]:
    """Combine external and teacher sentiment rows with explicit de-duplication.

    This is only used when the caller explicitly selects the ``combined``
    training mode. External rows win when the same normalised text appears in
    both sources. Teacher rows with a conflicting label for a duplicate text are
    dropped and counted, never silently relabelled.
    """
    combined: list[ExternalExample] = []
    stats = {
        "externalRows": 0,
        "teacherRows": 0,
        "teacherDuplicatesDropped": 0,
        "teacherConflictingLabelsDropped": 0,
        "combinedRows": 0,
    }
    seen: dict[str, ExternalExample] = {}

    for example in external_examples:
        text = _clean_text(example.text)
        if not text:
            continue
        key = _dedup_key(text)
        if key in seen:
            continue
        seen[key] = ExternalExample(text=text, sentiment=example.sentiment, source=example.source or "external")
        stats["externalRows"] += 1

    for example in teacher_examples:
        stats["teacherRows"] += 1
        text = _clean_text(getattr(example, "text", ""))
        sentiment = _map_label(getattr(example, "sentiment", None))
        if not text or sentiment is None:
            continue
        key = _dedup_key(text)
        if key in seen:
            if seen[key].sentiment != sentiment:
                stats["teacherConflictingLabelsDropped"] += 1
            else:
                stats["teacherDuplicatesDropped"] += 1
            continue
        seen[key] = ExternalExample(text=text, sentiment=sentiment, source="teacher:GEMINI/VERTEX_AI")
        stats["combinedRows"] += 1

    combined = list(seen.values())
    stats["combinedRows"] = len(combined)
    return combined, stats


def dataset_status() -> dict:
    """Return the cached manifest summary, or an unavailable status."""
    dataset_id_value = dataset_id()
    revision = dataset_revision()
    dataset_cache = cache_dir() / _safe_name(dataset_id_value)
    manifest_path = dataset_cache / "manifest.json"
    if not manifest_path.exists():
        return {
            "available": False,
            "id": dataset_id_value,
            "revision": revision,
            "manifestPath": str(manifest_path),
            "message": "External dataset has not been downloaded/prepared yet.",
        }
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {
            "available": False,
            "id": dataset_id_value,
            "revision": revision,
            "manifestPath": str(manifest_path),
            "message": f"External dataset manifest could not be read: {exc}",
        }
    return {
        "available": True,
        "id": manifest.get("dataset", {}).get("id", dataset_id_value),
        "revision": manifest.get("dataset", {}).get("revision", revision),
        "license": manifest.get("dataset", {}).get("license"),
        "sourceDatasets": manifest.get("dataset", {}).get("sourceDatasets"),
        "attribution": manifest.get("dataset", {}).get("attribution"),
        "counts": manifest.get("usableCounts"),
        "rawCounts": manifest.get("rawCounts"),
        "dedup": manifest.get("dedup"),
        "splits": manifest.get("splits"),
        "manifestPath": str(manifest_path),
    }
