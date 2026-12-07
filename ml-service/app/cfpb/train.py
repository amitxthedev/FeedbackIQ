from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from app.cfpb import importer as cfpb_importer

MODEL_DIR = Path(__file__).resolve().parents[2] / "models" / "cfpb"
MODEL_PATH = MODEL_DIR / "cfpb_response_model.joblib"
METRICS_PATH = MODEL_DIR / "cfpb_metrics.json"

TARGET = "company_response"
# Submission-time features only (no IDs, no post-outcome fields, no narrative, no ZIP, no company name)
FEATURE_FIELDS = ["product", "sub_product", "issue", "sub_issue", "state", "submitted_via", "tags"]
MIN_RECORDS = 200
MIN_PER_CLASS = 20


def _conn():
    # Use the dedicated CFPB DuckDB file (separate from feedback analytics DB).
    return cfpb_importer._conn()


def load_dataset(limit: int | None = None) -> list[dict]:
    con = _conn()
    try:
        q = f"""
            SELECT complaint_id, date_received, product, sub_product, issue, sub_issue, state, submitted_via, tags, company_response
            FROM cfpb_complaints
            WHERE company_response IS NOT NULL AND trim(company_response) <> ''
              AND product IS NOT NULL AND trim(product) <> ''
              AND issue IS NOT NULL AND trim(issue) <> ''
        """
        if limit:
            q += f" LIMIT {int(limit)}"
        rows = con.execute(q).fetchall()
        cols = ["complaint_id","date_received","product","sub_product","issue","sub_issue","state","submitted_via","tags","company_response"]
        return [dict(zip(cols, r)) for r in rows]
    finally:
        con.close()


def _text(row: dict) -> str:
    parts = []
    for f in FEATURE_FIELDS:
        v = (row.get(f) or "").strip()
        if v:
            parts.append(f"{f}:{v}")
    return " | ".join(parts)


def train(max_records: int = 5000, test_size: float = 0.2, random_state: int = 42) -> dict:
    rows = load_dataset(limit=max_records)
    if len(rows) < MIN_RECORDS:
        metrics = {
            "status": "INSUFFICIENT_DATA",
            "reason": f"Need at least {MIN_RECORDS} usable labeled records; found {len(rows)}.",
            "datasetSource": "CFPB Consumer Complaint Database (local import)",
            "totalUsableRecords": len(rows),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
            "model": None,
            "realDataUsed": True,
            "syntheticDataUsed": False,
        }
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
        return metrics

    # label distribution / filter rare classes
    from collections import Counter
    label_counts = Counter(r["company_response"].strip() for r in rows)
    valid_labels = {k for k, v in label_counts.items() if v >= MIN_PER_CLASS}
    rows = [r for r in rows if r["company_response"].strip() in valid_labels]
    dropped = sum(v for k, v in label_counts.items() if k not in valid_labels)
    if len(rows) < MIN_RECORDS or len(valid_labels) < 2:
        metrics = {
            "status": "INSUFFICIENT_DATA",
            "reason": f"After filtering rare classes (<{MIN_PER_CLASS}), insufficient usable data remains ({len(rows)} rows, {len(valid_labels)} classes).",
            "datasetSource": "CFPB Consumer Complaint Database (local import)",
            "totalUsableRecords": len(rows),
            "labelDistribution": dict(label_counts),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
            "realDataUsed": True,
            "syntheticDataUsed": False,
        }
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
        return metrics

    X = [_text(r) for r in rows]
    y = [r["company_response"].strip() for r in rows]
    ids = [r["complaint_id"] for r in rows]

    # dedupe by complaint_id already enforced; stratify if possible
    stratify = y if len(set(y)) > 1 else None
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=test_size, random_state=random_state, stratify=stratify)

    # baseline: majority class
    majority = Counter(y_train).most_common(1)[0][0]
    baseline_pred = [majority] * len(y_test)

    pipe = Pipeline([
        ("tfidf", TfidfVectorizer(max_features=20000, ngram_range=(1,2), min_df=2)),
        ("clf", LogisticRegression(max_iter=300, class_weight="balanced")),
    ])
    pipe.fit(X_train, y_train)
    pred = pipe.predict(X_test).tolist()

    labels = sorted(set(y))
    report = classification_report(y_test, pred, labels=labels, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_test, pred, labels=labels).tolist()

    metrics = {
        "status": "TRAINED",
        "datasetSource": "CFPB Consumer Complaint Database (local import)",
        "task": "Predict company_response from submission-time complaint fields (no narrative, no post-outcome leakage)",
        "target": TARGET,
        "features": FEATURE_FIELDS,
        "model": "tfidf-logistic-regression",
        "modelVersion": datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S"),
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "realDataUsed": True,
        "syntheticDataUsed": False,
        "totalUsableRecords": len(rows),
        "trainRecords": len(X_train),
        "testRecords": len(X_test),
        "droppedRareClassRecords": dropped,
        "labelDistribution": dict(Counter(y)),
        "accuracy": round(accuracy_score(y_test, pred), 6),
        "macroPrecision": round(precision_score(y_test, pred, average='macro', zero_division=0), 6),
        "macroRecall": round(recall_score(y_test, pred, average='macro', zero_division=0), 6),
        "macroF1": round(f1_score(y_test, pred, average='macro', zero_division=0), 6),
        "weightedF1": round(f1_score(y_test, pred, average='weighted', zero_division=0), 6),
        "baseline": {
            "type": "majority_class",
            "majorityClass": majority,
            "accuracy": round(accuracy_score(y_test, baseline_pred), 6),
            "macroF1": round(f1_score(y_test, baseline_pred, average='macro', zero_division=0), 6),
            "weightedF1": round(f1_score(y_test, baseline_pred, average='weighted', zero_division=0), 6),
        },
        "labels": labels,
        "confusionMatrix": cm,
        "perClass": {label: {"precision": round(report[label]["precision"],6), "recall": round(report[label]["recall"],6), "f1": round(report[label]["f1-score"],6), "support": int(report[label]["support"])} for label in labels if label in report},
        "limitations": [
            "No complaint narrative field present in this CSV; text classification not possible.",
            "Trained on CFPB financial complaint records only; not validated on general business feedback.",
            "Structured task uses submission-time fields; class imbalance may affect minority classes.",
            "Metrics are from a held-out test split of imported records, not from external business data."
        ],
    }

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipe, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


def status() -> dict:
    if METRICS_PATH.exists():
        try:
            return json.loads(METRICS_PATH.read_text(encoding='utf-8'))
        except Exception:
            pass
    return {"status": "MODEL_UNAVAILABLE", "reason": "No CFPB model trained yet.", "realDataUsed": True, "syntheticDataUsed": False}


def predict(product: str, sub_product: str = '', issue: str = '', sub_issue: str = '', state: str = '', submitted_via: str = '', tags: str = '') -> dict:
    if not MODEL_PATH.exists():
        return {"status": "MODEL_UNAVAILABLE", "reason": "No CFPB model trained yet."}
    model = joblib.load(MODEL_PATH)
    row = {"product": product, "sub_product": sub_product, "issue": issue, "sub_issue": sub_issue, "state": state, "submitted_via": submitted_via, "tags": tags}
    text = _text(row)
    pred = model.predict([text])[0]
    probs = model.predict_proba([text])[0]
    classes = model.classes_.tolist()
    prob_map = {str(c): round(float(p), 6) for c, p in zip(classes, probs)}
    top = sorted(prob_map.items(), key=lambda x: x[1], reverse=True)[:5]
    return {"status": "OK", "prediction": str(pred), "topProbabilities": top, "model": "tfidf-logistic-regression", "realDataUsed": True, "syntheticDataUsed": False}
