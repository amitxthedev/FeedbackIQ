"""DuckDB analytics store for FeedbackIQ.

MySQL remains the source of truth. DuckDB holds a denormalised analytical view
that is synchronised incrementally from MySQL. Nothing here invents data: every
row originates from an actual MySQL ``feedback`` record and analytics are
computed with real SQL.

Endpoints that use this module live in ``app.main``.
"""

from __future__ import annotations

import os
from pathlib import Path

import duckdb
import pymysql

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DUCKDB_PATH = BASE_DIR / "data" / "feedbackiq.duckdb"

FEEDBACK_TABLE = "feedback_events"


def duckdb_path() -> Path:
    return Path(os.getenv("FEEDBACKIQ_DUCKDB_PATH", str(DEFAULT_DUCKDB_PATH)))


def get_connection():
    path = duckdb_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(path))
    con.execute(
        f"""
        CREATE TABLE IF NOT EXISTS {FEEDBACK_TABLE} (
            feedback_id BIGINT PRIMARY KEY,
            product_id BIGINT NOT NULL,
            product_name VARCHAR,
            source_id BIGINT,
            external_id VARCHAR,
            author_name VARCHAR,
            author_email VARCHAR,
            rating INTEGER,
            text VARCHAR,
            sentiment VARCHAR,
            category VARCHAR,
            topic VARCHAR,
            subtopic VARCHAR,
            urgency VARCHAR,
            severity VARCHAR,
            emotion VARCHAR,
            summary VARCHAR,
            bug_description VARCHAR,
            analysis_provider VARCHAR,
            analysis_confidence DOUBLE,
            analyzed_at TIMESTAMP,
            submitted_at TIMESTAMP
        )
        """
    )
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS duckdb_sync_state (
            singleton BOOLEAN PRIMARY KEY DEFAULT TRUE,
            last_feedback_id BIGINT NOT NULL DEFAULT 0,
            updated_at TIMESTAMP,
            last_success_at TIMESTAMP,
            last_error VARCHAR,
            last_status VARCHAR
        )
        """
    )
    # Lightweight migration for existing DBs created before status columns existed.
    for col, ddl in [
        ("last_success_at", "ALTER TABLE duckdb_sync_state ADD COLUMN last_success_at TIMESTAMP"),
        ("last_error", "ALTER TABLE duckdb_sync_state ADD COLUMN last_error VARCHAR"),
        ("last_status", "ALTER TABLE duckdb_sync_state ADD COLUMN last_status VARCHAR"),
    ]:
        try:
            con.execute(ddl)
        except Exception:
            pass
    return con


def get_last_synced(con) -> int:
    row = con.execute(
        "SELECT last_feedback_id FROM duckdb_sync_state WHERE singleton = TRUE"
    ).fetchone()
    if row is None:
        return 0
    return int(row[0])


def set_last_synced(con, last_feedback_id: int, *, status: str = "ok", error: str | None = None) -> None:
    con.execute("DELETE FROM duckdb_sync_state WHERE singleton = TRUE")
    con.execute(
        """
        INSERT INTO duckdb_sync_state (singleton, last_feedback_id, updated_at, last_success_at, last_error, last_status)
        VALUES (TRUE, ?, CURRENT_TIMESTAMP, CASE WHEN ? = 'ok' THEN CURRENT_TIMESTAMP ELSE NULL END, ?, ?)
        """,
        [last_feedback_id, status, error, status],
    )


def record_sync_failure(con, last_feedback_id: int, error: str) -> None:
    # Preserve checkpoint; record failure for observability/recovery.
    con.execute("DELETE FROM duckdb_sync_state WHERE singleton = TRUE")
    con.execute(
        """
        INSERT INTO duckdb_sync_state (singleton, last_feedback_id, updated_at, last_success_at, last_error, last_status)
        VALUES (TRUE, ?, CURRENT_TIMESTAMP, NULL, ?, 'error')
        """,
        [last_feedback_id, error[:1000]],
    )


def sync_status(con) -> dict:
    row = con.execute(
        """
        SELECT last_feedback_id, updated_at, last_success_at, last_error, last_status
        FROM duckdb_sync_state WHERE singleton = TRUE
        """
    ).fetchone()
    if row is None:
        return {
            "lastFeedbackId": 0,
            "updatedAt": None,
            "lastSuccessAt": None,
            "lastError": None,
            "lastStatus": "never",
        }
    return {
        "lastFeedbackId": int(row[0] or 0),
        "updatedAt": str(row[1]) if row[1] is not None else None,
        "lastSuccessAt": str(row[2]) if row[2] is not None else None,
        "lastError": row[3],
        "lastStatus": row[4] or "unknown",
    }


def sync_from_mysql() -> dict:
    """Incrementally synchronise real feedback rows from MySQL into DuckDB."""

    host = os.getenv("MYSQL_HOST", "localhost")
    port = int(os.getenv("MYSQL_PORT", "3306"))
    user = os.getenv("MYSQL_USER", "feedbackiq")
    password = os.getenv("MYSQL_PASSWORD", "feedbackiq")
    database = os.getenv("MYSQL_DATABASE", "feedbackiq")

    con = get_connection()
    last_feedback_id = get_last_synced(con)
    # NOTE: the source-of-truth column holding the feedback body is
    # ``cleaned_text`` (``original_text`` keeps the raw submitted text).
    query = """
        SELECT f.id, f.product_id, p.name AS product_name, f.source_id, f.external_id,
               f.author_name, f.author_email, f.rating, f.cleaned_text AS text, f.sentiment, f.category,
               f.topic, f.subtopic, f.urgency, f.severity, f.emotion, f.summary,
               f.bug_description, f.analysis_provider, f.analysis_confidence, f.analyzed_at,
               f.submitted_at
        FROM feedback f
        LEFT JOIN products p ON p.id = f.product_id
        WHERE f.id > %s
        ORDER BY f.id ASC
    """
    try:
        with pymysql.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=database,
            charset="utf8mb4",
            cursorclass=pymysql.cursors.DictCursor,
            connect_timeout=10,
            read_timeout=30,
        ) as connection:
            with connection.cursor() as cursor:
                cursor.execute(query, (last_feedback_id,))
                rows = cursor.fetchall()

        inserted = 0
        max_feedback_id = last_feedback_id
        for row in rows:
            feedback_id = int(row["id"])
            con.execute(
                """
                INSERT OR REPLACE INTO feedback_events (
                    feedback_id, product_id, product_name, source_id, external_id,
                    author_name, author_email, rating, text, sentiment, category, topic,
                    subtopic, urgency, severity, emotion, summary, bug_description,
                    analysis_provider, analysis_confidence, analyzed_at, submitted_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    feedback_id,
                    int(row["product_id"]),
                    row["product_name"],
                    row["source_id"],
                    row["external_id"],
                    row["author_name"],
                    row["author_email"],
                    row["rating"],
                    row["text"],
                    row["sentiment"],
                    row["category"],
                    row["topic"],
                    row["subtopic"],
                    row["urgency"],
                    row["severity"],
                    row["emotion"],
                    row["summary"],
                    row["bug_description"],
                    row["analysis_provider"],
                    row["analysis_confidence"],
                    row["analyzed_at"],
                    row["submitted_at"],
                ],
            )
            inserted += 1
            max_feedback_id = feedback_id

        # Always record a successful sync (even when no new rows) so health is observable.
        set_last_synced(con, max_feedback_id, status="ok", error=None)
        status = sync_status(con)
        return {
            "status": "ok",
            "lastFeedbackId": max_feedback_id,
            "syncedRows": inserted,
            "lastSuccessAt": status["lastSuccessAt"],
        }
    except Exception as exc:
        # Preserve checkpoint; expose failure for recovery/observability.
        try:
            record_sync_failure(con, last_feedback_id, str(exc))
        except Exception:
            pass
        raise


def overview(con) -> dict:
    row = con.execute(
        """
        SELECT
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE sentiment = 'POSITIVE') AS positive,
            COUNT(*) FILTER (WHERE sentiment = 'NEGATIVE') AS negative,
            COUNT(*) FILTER (WHERE sentiment = 'NEUTRAL') AS neutral
        FROM feedback_events
        """
    ).fetchone()
    total = int(row[0] or 0)
    positive = int(row[1] or 0)
    negative = int(row[2] or 0)
    neutral = int(row[3] or 0)
    sufficient = total > 0
    return {
        "totalFeedback": total,
        "positive": positive,
        "negative": negative,
        "neutral": neutral,
        "positivePercent": round(100.0 * positive / total, 2) if total else 0.0,
        "negativePercent": round(100.0 * negative / total, 2) if total else 0.0,
        "neutralPercent": round(100.0 * neutral / total, 2) if total else 0.0,
        "sufficientData": sufficient,
        "reason": None if sufficient else "Insufficient data for reliable analysis",
    }


def trends(con, granularity: str = "day") -> list:
    func = {"day": "day", "week": "week", "month": "month"}.get(granularity, "day")
    rows = con.execute(
        f"""
        SELECT date_trunc('{func}', submitted_at) AS bucket, COUNT(*) AS count
        FROM feedback_events
        GROUP BY 1
        ORDER BY 1 ASC
        """
    ).fetchall()
    return [
        {"bucket": str(bucket), "feedbackCount": int(count)}
        for bucket, count in rows
    ]


def category_distribution(con) -> list:
    rows = con.execute(
        """
        SELECT category, COUNT(*) AS count
        FROM feedback_events
        GROUP BY 1
        ORDER BY 2 DESC
        """
    ).fetchall()
    return [
        {"category": category, "feedbackCount": int(count)}
        for category, count in rows
    ]
