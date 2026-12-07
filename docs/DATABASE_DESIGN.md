# FeedbackIQ — Database Design

## 1. Overview

FeedbackIQ stores its operational data in a relational database. The schema is
defined by 14 JPA entities under
`backend/src/main/java/com/feedbackiq/domain` and is materialised as MySQL DDL
in `database/01_schema.sql`.

| Property | Value |
| --- | --- |
| Database engine | MySQL 8.0+ (production / Docker), H2 in MySQL mode (local dev) |
| Character set / collation | `utf8mb4` / `utf8mb4_unicode_ci` |
| Storage engine | InnoDB |
| Primary keys | `BIGINT AUTO_INCREMENT` (Hibernate `IDENTITY`) |
| Timestamps | `DATETIME(6)`, stored in UTC (`hibernate.jdbc.time_zone=UTC`) |
| Audit columns | `created_at`, `updated_at` on every `BaseEntity` |
| Migration | `ddl-auto=update` for local use; `database/*.sql` for provisioned MySQL |

Every table extends `BaseEntity`, which contributes:

```java
@Id @GeneratedValue(strategy = GenerationType.IDENTITY)
private Long id;

@CreationTimestamp @Column(name = "created_at", nullable = false, updatable = false)
private Instant createdAt;

@UpdateTimestamp @Column(name = "updated_at", nullable = false)
private Instant updatedAt;
```

## 2. Table catalogue

| # | Table | Purpose |
| --- | --- | --- |
| 1 | `roles` | Built-in role catalogue (ADMIN, PRODUCT_MANAGER). |
| 2 | `users` | Application accounts and BCrypt password hashes. |
| 3 | `user_roles` | Many-to-many join between users and roles. |
| 4 | `products` | Product / workspace being analysed. |
| 5 | `feedback_sources` | Feedback channel catalogue (10 built-in types). |
| 6 | `issue_groups` | Clustered recurring issues per product. |
| 7 | `feedback` | Raw, cleaned and current-state feedback records. |
| 8 | `feedback_analysis` | Immutable per-run analysis history for each feedback item. |
| 9 | `feature_requests` | Feature suggestions extracted from feedback. |
| 10 | `analysis_jobs` | Batch analysis job tracking. |
| 11 | `ingestion_jobs` | File / API import job tracking. |
| 12 | `notifications` | Per-user in-app notifications. |
| 13 | `audit_logs` | Security-relevant action trail. |
| 14 | `ai_model_runs` | Provider call telemetry (latency, success, failures). |

The full entity-relationship diagram is in
[`DATABASE_ER_DIAGRAM.md`](./DATABASE_ER_DIAGRAM.md).

## 3. Table definitions

The authoritative column-level DDL is in
[`database/01_schema.sql`](../database/01_schema.sql). The tables below summarise
the meaning of each column and its constraints.

### 3.1 `roles`

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | BIGINT | PK, auto-increment | |
| `name` | VARCHAR(40) | NOT NULL, UNIQUE | `ADMIN` or `PRODUCT_MANAGER`. |
| `description` | VARCHAR(255) | NULL | Human-readable purpose. |
| `created_at`, `updated_at` | DATETIME(6) | NOT NULL | Audit. |

Seeded by `RoleInitializer` (order 0) on every startup if missing.

### 3.2 `users`

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | BIGINT | PK | |
| `full_name` | VARCHAR(120) | NOT NULL | Display name. |
| `email` | VARCHAR(190) | NOT NULL, UNIQUE | Login identifier (lower-cased by service). |
| `password_hash` | VARCHAR(100) | NOT NULL | BCrypt hash; never returned by the API. |
| `enabled` | BOOLEAN | NOT NULL, default TRUE | Disabled users cannot authenticate. |
| `last_login_at` | DATETIME(6) | NULL | Updated on successful login. |
| `created_at`, `updated_at` | DATETIME(6) | NOT NULL | Audit. |

Index: `idx_users_created_at (created_at)`.

### 3.3 `user_roles`

| Column | Type | Constraints |
| --- | --- | --- |
| `user_id` | BIGINT | PK part, FK → `users.id` ON DELETE CASCADE |
| `role_id` | BIGINT | PK part, FK → `roles.id` ON DELETE CASCADE |

Unique constraint `(user_id, role_id)`.

### 3.4 `products`

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | BIGINT | PK | |
| `owner_id` | BIGINT | NOT NULL, FK → `users.id` | |
| `name` | VARCHAR(150) | NOT NULL | Unique per owner. |
| `description` | VARCHAR(2000) | NULL | |
| `category` | VARCHAR(100) | NULL | Free-form product category. |
| `industry` | VARCHAR(100) | NULL | Free-form industry. |
| `status` | VARCHAR(20) | NOT NULL | `ACTIVE`, `PAUSED`, `ARCHIVED`. |
| `public_key` | VARCHAR(36) | NOT NULL, UNIQUE | UUID used by the public form URL. |
| `auto_analyze` | BOOLEAN | NOT NULL | Queue analysis automatically on ingest. |
| `web_form_enabled` | BOOLEAN | NOT NULL | Gate for the public form endpoint. |
| `demo_data` | BOOLEAN | NOT NULL | Marks the synthetic demo workspace. |
| `created_at`, `updated_at` | DATETIME(6) | NOT NULL | |

Unique `(owner_id, name)`; indexes on `status`, `created_at`.

### 3.5 `feedback_sources`

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | BIGINT | PK | |
| `type` | VARCHAR(40) | NOT NULL, UNIQUE | Enum `FeedbackSourceType`. |
| `name` | VARCHAR(100) | NOT NULL | Display name. |
| `description` | VARCHAR(500) | NULL | |
| `active` | BOOLEAN | NOT NULL | |
| `created_at`, `updated_at` | DATETIME(6) | NOT NULL | |

Ten fixed types: `CSV_UPLOAD`, `EXCEL_UPLOAD`, `MANUAL`, `WEB_FORM`, `REST_API`,
`PLAY_STORE`, `SURVEY`, `SOCIAL_MEDIA`, `SAMPLE_DATASET`, `OTHER`.

### 3.6 `issue_groups`

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | BIGINT | PK | |
| `product_id` | BIGINT | NOT NULL, FK → `products.id` ON DELETE CASCADE | |
| `title` | VARCHAR(250) | NOT NULL | Display title. |
| `normalized_title` | VARCHAR(250) | NOT NULL | Dedup key. Unique per product. |
| `description` | TEXT | NULL | |
| `category` | VARCHAR(40) | NULL | Enum `FeedbackCategory`. |
| `priority` | VARCHAR(20) | NOT NULL | `LOW`/`MEDIUM`/`HIGH`/`CRITICAL`. |
| `priority_score` | DOUBLE | NOT NULL | Weighted score 0–100. |
| `status` | VARCHAR(20) | NOT NULL | `OPEN`/`ACKNOWLEDGED`/`RESOLVED`. |
| `feedback_count` | BIGINT | NOT NULL | Number of linked feedback. |
| `negative_count` | BIGINT | NOT NULL | Count with negative sentiment. |
| `avg_severity` | DOUBLE | NOT NULL | Mean severity weight. |
| `dominant_severity` | VARCHAR(20) | NULL | Most frequent severity. |
| `first_seen_at`, `last_seen_at` | DATETIME(6) | NULL | Observation window. |

Unique `(product_id, normalized_title)`; indexes on `(product_id, priority)` and `status`.

### 3.7 `feedback`

| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | BIGINT | PK | |
| `product_id` | BIGINT | NOT NULL, FK → `products.id` ON DELETE CASCADE | |
| `source_id` | BIGINT | NOT NULL, FK → `feedback_sources.id` | |
| `issue_group_id` | BIGINT | NULL, FK → `issue_groups.id` ON DELETE SET NULL | |
| `external_id` | VARCHAR(150) | NULL | Origin system identifier. |
| `author_name` | VARCHAR(150) | NULL | Optional (anonymous form). |
| `author_email` | VARCHAR(200) | NULL | Optional. |
| `rating` | INT | NULL | 1–5 where supplied. |
| `language_code` | VARCHAR(12) | NULL | ISO language code. |
| `original_text` | TEXT | NOT NULL | Exactly as received. |
| `cleaned_text` | TEXT | NOT NULL | Normalised for hashing and matching. |
| `content_hash` | VARCHAR(64) | NOT NULL | SHA-256 of `cleaned_text`; dedup key. |
| `metadata_json` | TEXT | NULL | Source-specific metadata. |
| `submitted_at` | DATETIME(6) | NOT NULL | When the feedback was authored. |
| `status` | VARCHAR(20) | NOT NULL | `PENDING`/`ANALYZED`/`FAILED`. |
| `sentiment`, `category`, `topic`, `subtopic`, `emotion`, `urgency`, `severity` | various | NULL | Current analysis outputs. |
| `summary`, `bug_description` | TEXT | NULL | LLM/local summaries. |
| `analysis_provider`, `analysis_mode` | VARCHAR | NULL | Which provider produced the current values. |
| `analysis_confidence` | DOUBLE | NULL | Confidence of the current analysis. |
| `analyzed_at` | DATETIME(6) | NULL | Timestamp of last successful analysis. |

Unique `(product_id, content_hash)`; indexes on
`(product_id, submitted_at)`, `(product_id, sentiment)`,
`(product_id, category)`, `status`, `source_id`.

### 3.8 `feedback_analysis`

Stores **every** analysis attempt, so the history is auditable and failures are
visible. `feedback` holds only the latest successful values.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `feedback_id` | BIGINT NOT NULL FK | ON DELETE CASCADE. |
| `provider` | VARCHAR(30) NOT NULL | `GEMINI`, `VERTEX_AI`, `LOCAL_ML`, `RULE_BASELINE`. |
| `mode` | VARCHAR(20) NOT NULL | `LLM`, `ML`, `RULE_BASED`. |
| `model_name` | VARCHAR(100) | e.g. `gemini-2.0-flash`. |
| `success` | BOOLEAN NOT NULL | Failed attempts are retained. |
| `error_message` | VARCHAR(500) | Failure reason. |
| `latency_ms` | BIGINT | Provider latency. |
| `sentiment` … `severity` | VARCHAR | Parsed outputs. |
| `summary`, `bug_description` | TEXT | |
| `feature_requests_json` | TEXT | Raw extracted feature suggestions. |
| `confidence` | DOUBLE | |
| `raw_response` | TEXT | Provider payload (truncated) for debugging. |
| `primary_analysis` | BOOLEAN NOT NULL | Marks the row that produced the current feedback state. |

Indexes: `(feedback_id, created_at)`, `provider`.

### 3.9 `feature_requests`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `product_id` | BIGINT NOT NULL FK | ON DELETE CASCADE. |
| `feedback_id` | BIGINT NOT NULL FK | ON DELETE CASCADE. |
| `name` | VARCHAR(200) NOT NULL | Human-readable feature name. |
| `normalized_key` | VARCHAR(200) NOT NULL | Dedup key. Unique per feedback. |
| `description` | TEXT | |
| `sentiment`, `urgency` | VARCHAR | Context at extraction time. |

Unique `(feedback_id, normalized_key)`; indexes `(product_id, normalized_key)` and `created_at`.

### 3.10 `analysis_jobs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `product_id` | BIGINT NOT NULL FK | ON DELETE CASCADE. |
| `provider`, `mode` | VARCHAR NOT NULL | Requested provider and mode. |
| `status` | VARCHAR(20) NOT NULL | `QUEUED`, `RUNNING`, `COMPLETED`, `PARTIAL`, `FAILED`. |
| `scope` | VARCHAR(30) NOT NULL | e.g. `ALL_PENDING`, `SELECTED`. |
| `batch_size` | INT NOT NULL | LLM batch size used. |
| `total_items`, `processed_items`, `failed_items` | INT NOT NULL | Progress counters. |
| `error_message` | VARCHAR(1000) | Job-level failure. |
| `created_by` | BIGINT NULL FK | ON DELETE SET NULL. |
| `started_at`, `completed_at` | DATETIME(6) | |

Indexes: `(product_id, created_at)`, `status`.

### 3.11 `ingestion_jobs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `product_id` | BIGINT NOT NULL FK | ON DELETE CASCADE. |
| `source_type` | VARCHAR(40) NOT NULL | Channel used for the import. |
| `file_name` | VARCHAR(255) | Original upload name. |
| `status` | VARCHAR(20) NOT NULL | `COMPLETED`, `PARTIAL`, `FAILED`. |
| `total_records`, `success_count`, `duplicate_count`, `failure_count` | INT NOT NULL | Row outcome counters. |
| `report_json` | TEXT | Per-row error report. |
| `message` | VARCHAR(500) | Summary message. |
| `created_by` | BIGINT NULL FK | ON DELETE SET NULL. |
| `started_at`, `completed_at` | DATETIME(6) | |

Indexes: `(product_id, created_at)`, `status`.

### 3.12 `notifications`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `user_id` | BIGINT NOT NULL FK | ON DELETE CASCADE. |
| `product_id` | BIGINT NULL FK | ON DELETE CASCADE. |
| `type` | VARCHAR(30) NOT NULL | `ANOMALY`, `CRITICAL_ISSUE`, `INGESTION`, `ANALYSIS`, `INFO`. |
| `title` | VARCHAR(200) NOT NULL | |
| `message` | TEXT | |
| `severity` | VARCHAR(20) NOT NULL | |
| `read_flag` | BOOLEAN NOT NULL | `read` is a reserved word in SQL, hence `read_flag`. |
| `link` | VARCHAR(300) | Deep link into the SPA. |

Indexes: `(user_id, read_flag)`, `created_at`.

### 3.13 `audit_logs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `user_id` | BIGINT NULL FK | ON DELETE SET NULL. |
| `action` | VARCHAR(80) NOT NULL | e.g. `LOGIN`, `PRODUCT_CREATE`, `IMPORT`. |
| `entity_type`, `entity_id` | VARCHAR | Subject of the action. |
| `details` | TEXT | Human-readable description. |
| `ip_address` | VARCHAR(60) | Request origin. |

Indexes: `created_at`, `user_id`.

### 3.14 `ai_model_runs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK | |
| `provider` | VARCHAR(30) NOT NULL | |
| `model_name` | VARCHAR(100) | |
| `operation` | VARCHAR(50) NOT NULL | e.g. `ANALYZE_BATCH`. |
| `success` | BOOLEAN NOT NULL | |
| `latency_ms` | BIGINT | |
| `request_items`, `success_items`, `failure_items` | INT NOT NULL | Batch counters. |
| `error_message` | VARCHAR(1000) | |

Index: `created_at`.

## 4. Index strategy

| Index | Table | Why |
| --- | --- | --- |
| `uk_users_email` | `users` | Login lookup. |
| `idx_feedback_product_submitted` | `feedback` | Trend and window queries. |
| `idx_feedback_product_sentiment` | `feedback` | Sentiment breakdown per product. |
| `idx_feedback_product_category` | `feedback` | Category distribution and issue rebuild. |
| `uk_feedback_product_hash` | `feedback` | Import deduplication. |
| `idx_issue_product_priority` | `issue_groups` | Priority-sorted issue list. |
| `idx_analysis_feedback` | `feedback_analysis` | Analysis history per item. |
| `idx_feature_product_key` | `feature_requests` | Feature aggregation. |
| `idx_notifications_user_read` | `notifications` | Unread badge. |
| `idx_audit_created` | `audit_logs` | Admin audit pagination. |

`database/02_indexes.sql` adds optional composite indexes that match the heavier
analytics read patterns.

## 5. Data integrity rules

1. **Tenant isolation by product.** Every feedback, issue, feature, analysis job
   and ingestion job row carries `product_id`. Access is checked in
   `ProductAccessService` before any read or write.
2. **Idempotent ingestion.** A SHA-256 hash of the normalised text is unique per
   product, so re-importing the same file does not create duplicates.
3. **Analysis is append-only.** `feedback_analysis` never overwrites; a new row is
   written per attempt. `feedback` caches the latest successful result.
4. **Failures are first-class.** `feedback.status = FAILED` and
   `feedback_analysis.success = false` are persisted, never silently dropped.
5. **Referential integrity.** Cascades remove dependent rows when a product or
   feedback item is deleted; optional attribution is set to `NULL` rather than
   deleting history.

## 6. Local vs production storage

| Profile | Datasource | Schema management | Demo data |
| --- | --- | --- | --- |
| `dev` (default) | H2 file `./data/feedbackiq` in MySQL mode | `ddl-auto=update` | Seeded when `DEMO_SEED=true` |
| `mysql` | MySQL 8 via `MYSQL_*` env vars | `ddl-auto=update` + `database/*.sql` | Only when `DEMO_SEED=true` |
| `test` | In-memory H2 | `ddl-auto=create-drop` | Minimal fixtures |

## 7. Backup and retention notes

- `feedback.original_text` is the immutable source of truth; derived fields can
  be recomputed with a re-analysis run.
- `raw_response` in `feedback_analysis` can contain large provider payloads;
  prune it periodically on high-volume deployments.
- `audit_logs` and `ai_model_runs` grow monotonically; export to BigQuery
  (`/api/system/bigquery/sync`) for long-term retention.
