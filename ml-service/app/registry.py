"""Versioned model registry for the FeedbackIQ ML service.

The registry is a small JSON document stored next to the model artifacts. It is
the source of truth for:

* which model version is currently serving predictions (``activeVersion``),
* every version that has ever been trained, including rejected candidates,
* the training date and held-out evaluation metrics for each version,
* how many teacher labels were available at the last evaluation, so the
  scheduler can retrain after every ``retrainThreshold`` genuinely new labels.

Artifacts are stored per version under ``models/versions/<version>/``. The flat
``models/sentiment_model.joblib`` etc. files are kept as an *active alias* so the
existing prediction path and external tooling keep working unchanged.

Writes are atomic (write to a temp file, then ``os.replace``) so a crash during
a registry update cannot leave a half-written registry behind.
"""

from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_DIR = BASE_DIR / "models"
VERSIONS_DIR = MODEL_DIR / "versions"
REGISTRY_PATH = MODEL_DIR / "registry.json"

SCHEMA_VERSION = 1
DEFAULT_RETRAIN_THRESHOLD = 200

_lock = threading.RLock()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _default_registry() -> dict:
    return {
        "schemaVersion": SCHEMA_VERSION,
        "activeVersion": None,
        "lastEvaluatedLabelCount": 0,
        "retrainThreshold": DEFAULT_RETRAIN_THRESHOLD,
        "updatedAt": None,
        "versions": [],
    }


def load_registry() -> dict:
    """Return the registry, or a safe empty default when it does not exist yet."""
    with _lock:
        if not REGISTRY_PATH.exists():
            return _default_registry()
        try:
            data = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return _default_registry()
        if not isinstance(data, dict):
            return _default_registry()
        registry = _default_registry()
        registry.update(data)
        if not isinstance(registry.get("versions"), list):
            registry["versions"] = []
        return registry


def save_registry(registry: dict) -> None:
    """Atomically persist the registry document."""
    with _lock:
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        registry["updatedAt"] = now_iso()
        tmp = REGISTRY_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(registry, indent=2), encoding="utf-8")
        os.replace(tmp, REGISTRY_PATH)


def next_version_id(registry: dict) -> str:
    """Return a monotonic ``vN`` identifier that has not been used before."""
    highest = 0
    for entry in registry.get("versions", []):
        value = str(entry.get("version", ""))
        if value.startswith("v") and value[1:].isdigit():
            highest = max(highest, int(value[1:]))
    return f"v{highest + 1}"


def version_dir(version: str) -> Path:
    return VERSIONS_DIR / version


def active_entry(registry: dict) -> dict | None:
    active = registry.get("activeVersion")
    for entry in registry.get("versions", []):
        if entry.get("version") == active:
            return entry
    return None


def find_entry(registry: dict, version: str) -> dict | None:
    for entry in registry.get("versions", []):
        if entry.get("version") == version:
            return entry
    return None
