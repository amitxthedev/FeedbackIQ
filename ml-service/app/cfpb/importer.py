from __future__ import annotations

import csv
import io
import os
import zipfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Iterable, Optional

import duckdb

from app import duckdb_store

DEFAULT_SOURCE = os.getenv("FEEDBACKIQ_CFPB_SOURCE", "")
TABLE = "cfpb_complaints"
HISTORY_TABLE = "cfpb_import_history"
BASE_DIR = Path(__file__).resolve().parents[2]
DEFAULT_CFPB_DUCKDB_PATH = BASE_DIR / "data" / "cfpb.duckdb"


def cfpb_duckdb_path() -> Path:
    return Path(os.getenv("FEEDBACKIQ_CFPB_DUCKDB_PATH", str(DEFAULT_CFPB_DUCKDB_PATH)))

REQUIRED_COLUMNS = {
    "Date received",
    "Product",
    "Issue",
    "Company",
    "Company response to consumer",
    "Timely response?",
    "Complaint ID",
}

# Columns kept (original names preserved in mapping; stored normalized)
COLUMN_MAP = {
    "Date received": "date_received",
    "Product": "product",
    "Sub-product": "sub_product",
    "Issue": "issue",
    "Sub-issue": "sub_issue",
    "Company public response": "company_public_response",
    "Company": "company",
    "State": "state",
    "ZIP code": "zip_code",
    "Tags": "tags",
    "Submitted via": "submitted_via",
    "Date sent to company": "date_sent_to_company",
    "Company response to consumer": "company_response",
    "Timely response?": "timely_response",
    "Complaint ID": "complaint_id",
}


@dataclass
class ImportResult:
    import_id: int
    status: str
    source_path: str
    requested_records: int
    imported_records: int
    skipped_duplicates: int
    failed_records: int
    total_seen: int
    available_columns: list[str]
    started_at: str
    completed_at: str
    error_summary: str | None = None


def _conn():
    path = cfpb_duckdb_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(path))
    con.execute(f"""
        CREATE TABLE IF NOT EXISTS {TABLE} (
            complaint_id VARCHAR PRIMARY KEY,
            date_received VARCHAR,
            product VARCHAR,
            sub_product VARCHAR,
            issue VARCHAR,
            sub_issue VARCHAR,
            company_public_response VARCHAR,
            company VARCHAR,
            state VARCHAR,
            zip_code VARCHAR,
            tags VARCHAR,
            submitted_via VARCHAR,
            date_sent_to_company VARCHAR,
            company_response VARCHAR,
            timely_response VARCHAR,
            source VARCHAR,
            source_file VARCHAR,
            imported_at TIMESTAMP
        )
    """)
    con.execute(f"""
        CREATE TABLE IF NOT EXISTS {HISTORY_TABLE} (
            import_id BIGINT,
            started_at TIMESTAMP,
            completed_at TIMESTAMP,
            source_path VARCHAR,
            requested_records BIGINT,
            imported_records BIGINT,
            skipped_duplicates BIGINT,
            failed_records BIGINT,
            total_seen BIGINT,
            status VARCHAR,
            error_summary VARCHAR
        )
    """)
    return con


def _allowed_source_dirs() -> list[Path]:
    configured = os.getenv("FEEDBACKIQ_CFPB_SOURCE_DIR", "").strip()
    return [Path(configured).resolve()] if configured else [(BASE_DIR / "data").resolve()]


def resolve_source_path(source_path: str) -> Path:
    """Resolve a CFPB source file and keep it inside an allowed directory.

    This endpoint reads a file from the server's filesystem. Restricting the
    path prevents an unauthenticated caller from using it to probe or read
    arbitrary local files. Operators can widen the allowed root with
    ``FEEDBACKIQ_CFPB_SOURCE_DIR`` or disable the check entirely (not
    recommended) with ``FEEDBACKIQ_CFPB_ALLOW_ANY_PATH=true``.
    """
    if not source_path or not str(source_path).strip():
        raise ValueError(
            "sourcePath is required. Set FEEDBACKIQ_CFPB_SOURCE or pass an explicit path."
        )
    resolved = Path(source_path).expanduser().resolve()
    if os.getenv("FEEDBACKIQ_CFPB_ALLOW_ANY_PATH", "").strip().lower() in {"1", "true", "yes"}:
        return resolved
    allowed = _allowed_source_dirs()
    if not any(resolved == base or base in resolved.parents for base in allowed):
        raise ValueError(
            "sourcePath must be inside the configured CFPB source directory "
            f"({', '.join(str(d) for d in allowed)}). Set FEEDBACKIQ_CFPB_SOURCE_DIR "
            "to allow another location."
        )
    return resolved


def _open_csv(source_path: str):
    p = resolve_source_path(source_path)
    if not p.exists():
        raise FileNotFoundError(f"Dataset file not found: {source_path}")
    if p.suffix.lower() == ".zip":
        z = zipfile.ZipFile(p)
        # pick first csv
        name = next((n for n in z.namelist() if n.lower().endswith('.csv')), None)
        if not name:
            z.close()
            raise ValueError("No CSV file found inside zip archive")
        bf = z.open(name)
        tf = io.TextIOWrapper(bf, encoding='utf-8-sig', newline='')
        return tf, z
    f = open(p, 'r', encoding='utf-8-sig', newline='')
    return f, None


def preview_source(source_path: str = DEFAULT_SOURCE, limit: int = 5) -> dict:
    tf, z = _open_csv(source_path)
    try:
        reader = csv.DictReader(tf)
        headers = reader.fieldnames or []
        rows = []
        for i, row in enumerate(reader):
            if i >= limit:
                break
            rows.append({k: (v[:200] if isinstance(v, str) else v) for k, v in row.items()})
        missing_required = sorted([c for c in REQUIRED_COLUMNS if c not in headers])
        return {
            "sourcePath": source_path,
            "headers": headers,
            "missingRequiredColumns": missing_required,
            "sampleRows": rows,
            "narrativePresent": any(h.lower().find('narrative') >= 0 for h in headers),
        }
    finally:
        tf.close()
        if z: z.close()


def import_cfpb(source_path: str = DEFAULT_SOURCE, max_records: int = 5000, batch_size: int = 500) -> dict:
    started = datetime.now(timezone.utc)
    con = _conn()
    import_id = int(con.execute(f"SELECT COALESCE(MAX(import_id),0)+1 FROM {HISTORY_TABLE}").fetchone()[0])
    source_path = str(source_path)
    imported = 0
    skipped = 0
    failed = 0
    seen = 0
    available_columns: list[str] = []
    error_summary = None
    status = "RUNNING"
    try:
        tf, z = _open_csv(source_path)
        try:
            reader = csv.DictReader(tf)
            available_columns = reader.fieldnames or []
            missing_required = [c for c in REQUIRED_COLUMNS if c not in available_columns]
            if missing_required:
                raise ValueError(f"Missing required columns: {missing_required}")

            existing = set(r[0] for r in con.execute(f"SELECT complaint_id FROM {TABLE}").fetchall())
            batch = []
            for row in reader:
                if imported >= max_records:
                    break
                seen += 1
                try:
                    cid = (row.get('Complaint ID') or '').strip()
                    product = (row.get('Product') or '').strip()
                    issue = (row.get('Issue') or '').strip()
                    if not cid or not product or not issue:
                        failed += 1
                        continue
                    if cid in existing:
                        skipped += 1
                        continue
                    rec = {
                        'complaint_id': cid,
                        'date_received': (row.get('Date received') or '').strip() or None,
                        'product': product,
                        'sub_product': (row.get('Sub-product') or '').strip() or None,
                        'issue': issue,
                        'sub_issue': (row.get('Sub-issue') or '').strip() or None,
                        'company_public_response': (row.get('Company public response') or '').strip() or None,
                        'company': (row.get('Company') or '').strip() or None,
                        'state': (row.get('State') or '').strip() or None,
                        'zip_code': (row.get('ZIP code') or '').strip() or None,
                        'tags': (row.get('Tags') or '').strip() or None,
                        'submitted_via': (row.get('Submitted via') or '').strip() or None,
                        'date_sent_to_company': (row.get('Date sent to company') or '').strip() or None,
                        'company_response': (row.get('Company response to consumer') or '').strip() or None,
                        'timely_response': (row.get('Timely response?') or '').strip() or None,
                        'source': 'CFPB',
                        'source_file': os.path.basename(source_path),
                        'imported_at': datetime.now(timezone.utc),
                    }
                    batch.append(rec)
                    existing.add(cid)
                    if len(batch) >= batch_size:
                        _insert_batch(con, batch)
                        imported += len(batch)
                        batch = []
                except Exception:
                    failed += 1
            if batch and imported < max_records:
                remaining = max_records - imported
                batch = batch[:remaining]
                if batch:
                    _insert_batch(con, batch)
                    imported += len(batch)
            status = "COMPLETED"
        finally:
            tf.close()
            if z: z.close()
    except Exception as e:
        status = "FAILED"
        error_summary = str(e)[:1000]
        raise
    finally:
        completed = datetime.now(timezone.utc)
        try:
            con.execute(f"""
                INSERT INTO {HISTORY_TABLE}
                (import_id, started_at, completed_at, source_path, requested_records, imported_records, skipped_duplicates, failed_records, total_seen, status, error_summary)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, [import_id, started, completed, source_path, max_records, imported, skipped, failed, seen, status, error_summary])
        except Exception:
            pass
        con.close()

    return {
        "importId": import_id,
        "status": status,
        "sourcePath": source_path,
        "requestedRecords": max_records,
        "importedRecords": imported,
        "skippedDuplicates": skipped,
        "failedRecords": failed,
        "totalSeen": seen,
        "availableColumns": available_columns,
        "narrativePresent": any(h.lower().find('narrative') >= 0 for h in available_columns),
        "startedAt": started.isoformat(),
        "completedAt": completed.isoformat(),
        "errorSummary": error_summary,
    }


def _insert_batch(con, rows: list[dict]):
    cols = ['complaint_id','date_received','product','sub_product','issue','sub_issue','company_public_response','company','state','zip_code','tags','submitted_via','date_sent_to_company','company_response','timely_response','source','source_file','imported_at']
    placeholders = ','.join(['?']*len(cols))
    sql = f"INSERT OR IGNORE INTO {TABLE} ({','.join(cols)}) VALUES ({placeholders})"
    con.executemany(sql, [[r[c] for c in cols] for r in rows])


def dataset_summary() -> dict:
    con = _conn()
    try:
        total = con.execute(f"SELECT COUNT(*) FROM {TABLE}").fetchone()[0]
        by_product = con.execute(f"SELECT product, COUNT(*) c FROM {TABLE} GROUP BY 1 ORDER BY c DESC LIMIT 15").fetchall()
        by_issue = con.execute(f"SELECT issue, COUNT(*) c FROM {TABLE} GROUP BY 1 ORDER BY c DESC LIMIT 15").fetchall()
        by_response = con.execute(f"SELECT company_response, COUNT(*) c FROM {TABLE} GROUP BY 1 ORDER BY c DESC LIMIT 15").fetchall()
        by_timely = con.execute(f"SELECT timely_response, COUNT(*) c FROM {TABLE} GROUP BY 1 ORDER BY c DESC").fetchall()
        missing_narrative = True
        cols = [r[1] for r in con.execute(f"PRAGMA table_info('{TABLE}')").fetchall()]
        last = con.execute(f"SELECT MAX(imported_at) FROM {TABLE}").fetchone()[0]
        history = con.execute(f"SELECT import_id, started_at, completed_at, source_path, requested_records, imported_records, skipped_duplicates, failed_records, total_seen, status, error_summary FROM {HISTORY_TABLE} ORDER BY import_id DESC LIMIT 10").fetchall()
        return {
            "source": "CFPB Consumer Complaint Database (local CSV/ZIP import)",
            "table": TABLE,
            "totalRecords": int(total),
            "narrativePresent": False,
            "availableColumns": cols,
            "lastImportedAt": str(last) if last else None,
            "byProduct": [{"label": r[0], "count": int(r[1])} for r in by_product],
            "byIssue": [{"label": r[0], "count": int(r[1])} for r in by_issue],
            "byCompanyResponse": [{"label": r[0], "count": int(r[1])} for r in by_response],
            "byTimelyResponse": [{"label": r[0], "count": int(r[1])} for r in by_timely],
            "imports": [
                {
                    "importId": int(r[0]), "startedAt": str(r[1]), "completedAt": str(r[2]),
                    "sourcePath": r[3], "requestedRecords": int(r[4] or 0), "importedRecords": int(r[5] or 0),
                    "skippedDuplicates": int(r[6] or 0), "failedRecords": int(r[7] or 0), "totalSeen": int(r[8] or 0),
                    "status": r[9], "errorSummary": r[10]
                } for r in history
            ],
        }
    finally:
        con.close()
