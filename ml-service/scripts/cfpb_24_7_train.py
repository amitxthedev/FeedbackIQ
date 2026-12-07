from __future__ import annotations

import argparse
import csv
import io
import json
import os
import sys
import time
import traceback
import zipfile
from datetime import datetime, timezone
from pathlib import Path

# Allow running as: python scripts/cfpb_24_7_train.py (from ml-service/)
THIS_DIR = Path(__file__).resolve().parent
ML_SERVICE_ROOT = THIS_DIR.parent
if str(ML_SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_SERVICE_ROOT))

from app.cfpb import importer as cfpb_importer  # noqa: E402
from app.cfpb import train as cfpb_train  # noqa: E402

DEFAULT_SOURCE = r"C:\Users\amitr\Downloads\complaints.csv.zip"
DATA_DIR = ML_SERVICE_ROOT / "data" / "cfpb"
PROGRESS_PATH = DATA_DIR / "progress.json"
STATUS_PATH = DATA_DIR / "live_status.json"
LOG_PATH = DATA_DIR / "training_24_7.log"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def log(msg: str) -> None:
    line = f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {msg}"
    print(line, flush=True)
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with LOG_PATH.open("a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        # Logging must never crash the training loop.
        pass


def load_json(path: Path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def write_status(status: dict) -> None:
    status["updatedAt"] = now_iso()
    save_json(STATUS_PATH, status)


def fmt_eta(seconds: float | None) -> str:
    if seconds is None or seconds < 0:
        return "unknown"
    s = int(seconds)
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    if h >= 24:
        d, h = divmod(h, 24)
        return f"{d}d {h}h {m}m"
    if h > 0:
        return f"{h}h {m}m {sec}s"
    return f"{m}m {sec}s"


def connect_with_retry(retries: int = 5, delay: float = 2.0):
    last = None
    for i in range(retries):
        try:
            return cfpb_importer._conn()
        except Exception as e:
            last = e
            log(f"DB connect failed (attempt {i+1}/{retries}): {e}")
            time.sleep(delay * (i + 1))
    raise last


def count_rows() -> int:
    con = connect_with_retry()
    try:
        return int(con.execute(f"SELECT COUNT(*) FROM {cfpb_importer.TABLE}").fetchone()[0])
    finally:
        con.close()


def network_available(test_url: str, timeout: float = 5.0) -> bool:
    # Optional network probe. Used only when --source-url is configured.
    try:
        import urllib.request

        req = urllib.request.Request(test_url, method="HEAD")
        with urllib.request.urlopen(req, timeout=timeout):
            return True
    except Exception:
        return False


def ensure_source_available(source_path: str, source_url: str | None, backoff_state: dict) -> str:
    """Ensure local source exists. If URL is provided, retry download when network returns."""
    p = Path(source_path)
    if p.exists() and p.stat().st_size > 0:
        backoff_state["networkErrors"] = 0
        return str(p)

    if not source_url:
        raise FileNotFoundError(
            f"Local source not found or empty: {source_path}. "
            "Provide an existing --source or a --source-url for retry download."
        )

    wait = min(300, 5 * (2 ** min(backoff_state.get("networkErrors", 0), 6)))
    if not network_available(source_url):
        log(f"Network/source not reachable. Will retry after {wait}s (source-url mode).")
        time.sleep(wait)
        backoff_state["networkErrors"] = backoff_state.get("networkErrors", 0) + 1
        raise ConnectionError("Source URL not reachable yet")

    log(f"Downloading source from URL to {source_path} (streaming)...")
    import urllib.request

    tmp = p.with_suffix(p.suffix + ".part")
    p.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(source_url, timeout=60) as r, tmp.open("wb") as f:
        total = 0
        while True:
            chunk = r.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
            total += len(chunk)
            if total % (100 * 1024 * 1024) < 1024 * 1024:
                log(f"Download progress: {total / (1024 * 1024):.1f} MB")
    tmp.replace(p)
    log(f"Download complete: {p} ({p.stat().st_size} bytes)")
    backoff_state["networkErrors"] = 0
    return str(p)


def open_reader(source_path: str):
    tf, z = cfpb_importer._open_csv(source_path)
    reader = csv.DictReader(tf)
    headers = reader.fieldnames or []
    missing_required = [c for c in cfpb_importer.REQUIRED_COLUMNS if c not in headers]
    if missing_required:
        tf.close()
        if z:
            z.close()
        raise ValueError(f"Missing required columns: {missing_required}")
    return tf, z, reader, headers


def close_reader(tf, z) -> None:
    try:
        if tf:
            tf.close()
    finally:
        if z:
            z.close()


def parse_args():
    p = argparse.ArgumentParser(description="Resumable 24/7 CFPB import+train loop (real data only).")
    p.add_argument("--source", default=DEFAULT_SOURCE, help="Local CFPB .zip or .csv path")
    p.add_argument("--source-url", default=None, help="Optional URL to download source if missing (network retry/backoff)")
    p.add_argument("--chunk-size", type=int, default=5000, help="New records to import per cycle")
    p.add_argument("--batch-size", type=int, default=500, help="DB insert batch size")
    p.add_argument("--max-total", type=int, default=0, help="Stop importing after this many total rows in DB (0 = no limit)")
    p.add_argument("--train-every", type=int, default=1, help="Train every N cycles")
    p.add_argument("--max-train-records", type=int, default=200000, help="Max records passed to trainer (from DB)")
    p.add_argument("--test-size", type=float, default=0.2)
    p.add_argument("--sleep-seconds", type=float, default=10.0, help="Sleep between cycles when idle/exhausted")
    p.add_argument("--error-backoff-seconds", type=float, default=15.0, help="Base backoff after errors")
    p.add_argument("--max-backoff-seconds", type=float, default=300.0)
    p.add_argument("--total-rows", type=int, default=19665478, help="Known total CSV rows for ETA (0 disables ETA)")
    p.add_argument("--once", action="store_true", help="Run one cycle then exit")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_json(
        PROGRESS_PATH,
        {
            "sourcePath": args.source,
            "rowsSeen": 0,
            "totalImported": 0,
            "totalSkipped": 0,
            "totalFailed": 0,
            "cycles": 0,
            "trainRuns": 0,
            "fileExhausted": False,
            "lastError": None,
            "lastTrainStatus": None,
            "lastTrainAt": None,
        },
    )
    progress["sourcePath"] = args.source

    backoff_state = {"networkErrors": 0}
    consecutive_errors = 0
    run_started = time.time()
    run_started_seen = int(progress.get("rowsSeen", 0))

    log("=== CFPB 24/7 import+train started ===")
    log(f"source={args.source}")
    log(f"source_url={args.source_url or '(none - local mode)'}")
    log(f"chunk_size={args.chunk_size} batch_size={args.batch_size} max_total={args.max_total or 'ALL'} once={args.once}")
    log(f"total_rows_for_eta={args.total_rows or 'disabled'}")
    log(f"progress_file={PROGRESS_PATH}")
    log(f"status_file={STATUS_PATH}")
    log("NOTE: Uses real local CFPB data only. No synthetic data. Metrics come from held-out test split.")

    tf = z = reader = None
    reader_headers: list[str] = []
    reader_seen = 0  # rows seen in current open reader
    reader_source = None

    def ensure_reader(source: str, target_seen: int):
        nonlocal tf, z, reader, reader_headers, reader_seen, reader_source
        if reader is not None and reader_source == source and reader_seen <= target_seen:
            # Fast-forward to target_seen if needed (usually no-op for continuous pass).
            while reader_seen < target_seen:
                try:
                    next(reader)
                except StopIteration:
                    return False
                reader_seen += 1
                if reader_seen % 200000 == 0:
                    log(f"Resume skip progress: {reader_seen}/{target_seen} rows...")
            return True

        # (Re)open and skip once.
        close_reader(tf, z)
        tf, z, reader, reader_headers = open_reader(source)
        reader_source = source
        reader_seen = 0
        log(f"Opened source for continuous pass: {source}")
        while reader_seen < target_seen:
            try:
                next(reader)
            except StopIteration:
                return False
            reader_seen += 1
            if reader_seen % 200000 == 0:
                log(f"Resume skip progress: {reader_seen}/{target_seen} rows...")
        if target_seen > 0:
            log(f"Resume position reached: rowsSeen={reader_seen}")
        return True

    while True:
        try:
            source = ensure_source_available(args.source, args.source_url, backoff_state)
            total_before = count_rows()
            log(
                f"Cycle {progress.get('cycles', 0) + 1} start | DB rows={total_before} | rowsSeen={progress.get('rowsSeen', 0)} | exhausted={progress.get('fileExhausted', False)}"
            )

            if args.max_total and total_before >= args.max_total:
                msg = f"max_total reached ({total_before} >= {args.max_total}). Import paused; continuing watch mode."
                log(msg)
                write_status({"state": "IDLE_MAX_TOTAL_REACHED", "message": msg, "dbTotalRecords": total_before, "progress": progress})
                if args.once:
                    return 0
                time.sleep(max(args.sleep_seconds, 30))
                continue

            if progress.get("fileExhausted"):
                log(f"Source previously exhausted. Watching for changes/new source. Sleeping {args.sleep_seconds}s...")
                write_status({"state": "IDLE_FILE_EXHAUSTED", "message": "All rows seen. Watching for new data/source changes.", "dbTotalRecords": total_before, "progress": progress})
                if args.once:
                    return 0
                time.sleep(max(args.sleep_seconds, 30))
                try:
                    p = Path(source)
                    sig = f"{p.stat().st_size}:{int(p.stat().st_mtime)}"
                    if sig != progress.get("sourceSignature"):
                        log(f"Source changed (signature {progress.get('sourceSignature')} -> {sig}); resetting rowsSeen to rescan.")
                        progress["rowsSeen"] = 0
                        progress["fileExhausted"] = False
                        progress["sourceSignature"] = sig
                        save_json(PROGRESS_PATH, progress)
                        close_reader(tf, z)
                        tf = z = reader = None
                        reader_seen = 0
                except Exception:
                    pass
                continue

            has_more = ensure_reader(source, int(progress.get("rowsSeen", 0)))
            if not has_more:
                progress["fileExhausted"] = True
                save_json(PROGRESS_PATH, progress)
                log("Source exhausted while seeking resume position.")
                continue

            remaining = (args.max_total - total_before) if args.max_total else args.chunk_size
            chunk_target = max(1, min(args.chunk_size, remaining))
            write_status({"state": "IMPORTING", "message": "Importing real CFPB rows...", "dbTotalRecords": total_before, "chunkTarget": chunk_target, "progress": progress})

            # Import one chunk from the already-open continuous reader.
            con = connect_with_retry()
            imported = 0
            skipped = 0
            failed = 0
            file_exhausted = False
            batch = []
            try:
                def flush_batch():
                    nonlocal imported, skipped
                    if not batch:
                        return
                    before = int(con.execute(f"SELECT COUNT(*) FROM {cfpb_importer.TABLE}").fetchone()[0])
                    cfpb_importer._insert_batch(con, batch)
                    after = int(con.execute(f"SELECT COUNT(*) FROM {cfpb_importer.TABLE}").fetchone()[0])
                    ins = max(0, after - before)
                    dups = max(0, len(batch) - ins)
                    batch.clear()
                    imported += ins
                    skipped += dups
                    elapsed = max(1e-6, time.time() - run_started)
                    delta = max(0, reader_seen - run_started_seen)
                    rate = (delta / elapsed) if delta > 0 else 0.0
                    eta_part = ""
                    if args.total_rows and rate > 0:
                        remaining_rows = max(0, args.total_rows - reader_seen)
                        pct = min(100.0, (reader_seen / args.total_rows) * 100.0)
                        eta_part = f" | {pct:.4f}% | {rate:.2f} rows/sec | ETA {fmt_eta(remaining_rows / rate)}"
                    log(f"Imported +{ins} (dups={dups}) | chunk imported={imported}/{chunk_target} seen={reader_seen} failed={failed}{eta_part}")

                while imported < chunk_target:
                    try:
                        row = next(reader)
                    except StopIteration:
                        file_exhausted = True
                        break
                    reader_seen += 1
                    try:
                        cid = (row.get("Complaint ID") or "").strip()
                        product = (row.get("Product") or "").strip()
                        issue = (row.get("Issue") or "").strip()
                        if not cid or not product or not issue:
                            failed += 1
                            continue
                        batch.append({
                            "complaint_id": cid,
                            "date_received": (row.get("Date received") or "").strip() or None,
                            "product": product,
                            "sub_product": (row.get("Sub-product") or "").strip() or None,
                            "issue": issue,
                            "sub_issue": (row.get("Sub-issue") or "").strip() or None,
                            "company_public_response": (row.get("Company public response") or "").strip() or None,
                            "company": (row.get("Company") or "").strip() or None,
                            "state": (row.get("State") or "").strip() or None,
                            "zip_code": (row.get("ZIP code") or "").strip() or None,
                            "tags": (row.get("Tags") or "").strip() or None,
                            "submitted_via": (row.get("Submitted via") or "").strip() or None,
                            "date_sent_to_company": (row.get("Date sent to company") or "").strip() or None,
                            "company_response": (row.get("Company response to consumer") or "").strip() or None,
                            "timely_response": (row.get("Timely response?") or "").strip() or None,
                            "source": "CFPB",
                            "source_file": os.path.basename(source),
                            "imported_at": datetime.now(timezone.utc),
                        })
                        if len(batch) >= args.batch_size:
                            flush_batch()
                    except Exception:
                        failed += 1
                        continue

                if batch:
                    # flush remaining
                    before = int(con.execute(f"SELECT COUNT(*) FROM {cfpb_importer.TABLE}").fetchone()[0])
                    cfpb_importer._insert_batch(con, batch)
                    after = int(con.execute(f"SELECT COUNT(*) FROM {cfpb_importer.TABLE}").fetchone()[0])
                    ins = max(0, after - before)
                    dups = max(0, len(batch) - ins)
                    imported += ins
                    skipped += dups
                    batch.clear()
                    log(f"Imported +{ins} (dups={dups}) | final batch, chunk imported={imported}, seen={reader_seen}")
            finally:
                con.close()

            progress["rowsSeen"] = reader_seen
            progress["totalImported"] = int(progress.get("totalImported", 0)) + imported
            progress["totalSkipped"] = int(progress.get("totalSkipped", 0)) + skipped
            progress["totalFailed"] = int(progress.get("totalFailed", 0)) + failed
            progress["lastImportAt"] = now_iso()
            progress["fileExhausted"] = bool(file_exhausted)
            try:
                p = Path(source)
                progress["sourceSignature"] = f"{p.stat().st_size}:{int(p.stat().st_mtime)}"
            except Exception:
                pass
            save_json(PROGRESS_PATH, progress)

            total_after = count_rows()
            elapsed = max(1e-6, time.time() - run_started)
            seen_delta = max(0, reader_seen - run_started_seen)
            rows_per_sec = (seen_delta / elapsed) if seen_delta > 0 else 0.0
            eta_seconds = None
            pct = None
            if args.total_rows and args.total_rows > 0:
                pct = min(100.0, (reader_seen / args.total_rows) * 100.0)
                remaining_rows = max(0, args.total_rows - reader_seen)
                if rows_per_sec > 0:
                    eta_seconds = remaining_rows / rows_per_sec
            eta_text = fmt_eta(eta_seconds)
            pct_text = f"{pct:.4f}%" if pct is not None else "n/a"
            rate_text = f"{rows_per_sec:.2f} rows/sec" if rows_per_sec > 0 else "n/a"
            log(
                f"Import done | +imported={imported} skipped={skipped} failed={failed} "
                f"seen={reader_seen} exhausted={file_exhausted} | DB rows={total_after} | progress={pct_text} | rate={rate_text} | ETA={eta_text}"
            )

            do_train = (args.train_every > 0) and (((int(progress.get("cycles", 0)) + 1) % args.train_every) == 0)
            if do_train:
                write_status({"state": "TRAINING", "message": "Training/evaluating on real imported CFPB data...", "dbTotalRecords": total_after, "progress": progress})
                log(f"Training started (max_train_records={args.max_train_records})...")
                metrics = cfpb_train.train(max_records=args.max_train_records, test_size=args.test_size)
                progress["trainRuns"] = int(progress.get("trainRuns", 0)) + 1
                progress["lastTrainAt"] = now_iso()
                progress["lastTrainStatus"] = metrics.get("status")
                progress["lastMetrics"] = {
                    "status": metrics.get("status"),
                    "trainedAt": metrics.get("trainedAt"),
                    "totalUsableRecords": metrics.get("totalUsableRecords"),
                    "trainRecords": metrics.get("trainRecords"),
                    "testRecords": metrics.get("testRecords"),
                    "accuracy": metrics.get("accuracy"),
                    "macroF1": metrics.get("macroF1"),
                    "weightedF1": metrics.get("weightedF1"),
                    "baseline": metrics.get("baseline"),
                    "model": metrics.get("model"),
                    "realDataUsed": metrics.get("realDataUsed"),
                    "syntheticDataUsed": metrics.get("syntheticDataUsed"),
                }
                save_json(PROGRESS_PATH, progress)
                log("Training result: " + json.dumps(progress["lastMetrics"], ensure_ascii=False))

            progress["cycles"] = int(progress.get("cycles", 0)) + 1
            progress["lastError"] = None
            progress["lastCycleAt"] = now_iso()
            progress["eta"] = {
                "totalRows": args.total_rows,
                "rowsSeen": reader_seen,
                "percent": round(pct, 6) if pct is not None else None,
                "rowsPerSec": round(rows_per_sec, 4) if rows_per_sec > 0 else None,
                "etaSeconds": int(eta_seconds) if eta_seconds is not None else None,
                "etaText": eta_text,
            }
            save_json(PROGRESS_PATH, progress)
            write_status({"state": "OK", "message": "Cycle completed. Real data only.", "dbTotalRecords": total_after, "lastMetrics": progress.get("lastMetrics"), "eta": progress["eta"], "progress": progress})

            consecutive_errors = 0
            if args.once:
                log("Once mode complete. Exiting.")
                close_reader(tf, z)
                return 0

            if file_exhausted:
                log(f"Source exhausted (all rows seen). Sleeping {max(args.sleep_seconds,30)}s before watch/recheck...")
                close_reader(tf, z)
                tf = z = reader = None
                reader_source = None
                time.sleep(max(args.sleep_seconds, 30))
            else:
                # Continuous pass: do NOT reopen/rescan. Tiny pause for responsiveness.
                time.sleep(max(0.2, min(args.sleep_seconds, 2.0)))

        except KeyboardInterrupt:
            log("Stopped by user (KeyboardInterrupt). Progress saved.")
            write_status({"state": "STOPPED", "message": "Stopped by user. Progress saved.", "progress": progress})
            close_reader(tf, z)
            return 0
        except Exception as e:
            consecutive_errors += 1
            err = f"{type(e).__name__}: {e}"
            progress["lastError"] = err
            progress["lastErrorAt"] = now_iso()
            progress["consecutiveErrors"] = consecutive_errors
            save_json(PROGRESS_PATH, progress)
            write_status({"state": "ERROR_RETRYING", "message": err, "progress": progress})
            log(f"ERROR (will retry): {err}")
            log(traceback.format_exc().splitlines()[-1])
            # Close reader so next loop reopens and resumes from checkpoint.
            close_reader(tf, z)
            tf = z = reader = None
            reader_source = None
            wait = min(args.max_backoff_seconds, args.error_backoff_seconds * (2 ** min(consecutive_errors - 1, 6)))
            log(f"Retrying in {wait:.1f}s...")
            if args.once:
                return 1
            time.sleep(wait)


if __name__ == "__main__":
    raise SystemExit(main())
