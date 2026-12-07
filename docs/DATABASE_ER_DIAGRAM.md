# FeedbackIQ — Database ER Diagram

The diagram below is generated from the JPA entities in
`backend/src/main/java/com/feedbackiq/domain`. It uses Mermaid `erDiagram`
syntax, which renders directly on GitHub, GitLab and most Markdown viewers.

```mermaid
erDiagram
    ROLE ||--o{ USER_ROLE : "assigned to"
    USER ||--o{ USER_ROLE : "has"
    USER ||--o{ PRODUCT : "owns"
    USER ||--o{ ANALYSIS_JOB : "requested"
    USER ||--o{ INGESTION_JOB : "created"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ AUDIT_LOG : "performs"

    PRODUCT ||--o{ FEEDBACK : "receives"
    PRODUCT ||--o{ ISSUE_GROUP : "clusters"
    PRODUCT ||--o{ FEATURE_REQUEST : "tracks"
    PRODUCT ||--o{ ANALYSIS_JOB : "scoped to"
    PRODUCT ||--o{ INGESTION_JOB : "scoped to"
    PRODUCT ||--o{ NOTIFICATION : "about"

    FEEDBACK_SOURCE ||--o{ FEEDBACK : "supplies"
    FEEDBACK ||--o{ FEEDBACK_ANALYSIS : "history"
    FEEDBACK ||--o{ FEATURE_REQUEST : "proposes"
    ISSUE_GROUP ||--o{ FEEDBACK : "groups"

    ROLE {
        BIGINT id PK
        VARCHAR name UK "ADMIN | PRODUCT_MANAGER"
        VARCHAR description
        DATETIME created_at
        DATETIME updated_at
    }

    USER {
        BIGINT id PK
        VARCHAR full_name
        VARCHAR email UK
        VARCHAR password_hash "BCrypt"
        BOOLEAN enabled
        DATETIME last_login_at
        DATETIME created_at
        DATETIME updated_at
    }

    USER_ROLE {
        BIGINT user_id FK
        BIGINT role_id FK
    }

    PRODUCT {
        BIGINT id PK
        BIGINT owner_id FK
        VARCHAR name "unique per owner"
        VARCHAR description
        VARCHAR category
        VARCHAR industry
        VARCHAR status "ACTIVE | PAUSED | ARCHIVED"
        VARCHAR public_key UK "UUID for web form"
        BOOLEAN auto_analyze
        BOOLEAN web_form_enabled
        BOOLEAN demo_data
        DATETIME created_at
        DATETIME updated_at
    }

    FEEDBACK_SOURCE {
        BIGINT id PK
        VARCHAR type UK "CSV_UPLOAD ... OTHER"
        VARCHAR name
        VARCHAR description
        BOOLEAN active
        DATETIME created_at
        DATETIME updated_at
    }

    FEEDBACK {
        BIGINT id PK
        BIGINT product_id FK
        BIGINT source_id FK
        BIGINT issue_group_id FK
        VARCHAR external_id
        VARCHAR author_name
        VARCHAR author_email
        INT rating
        VARCHAR language_code
        TEXT original_text
        TEXT cleaned_text
        VARCHAR content_hash "unique per product"
        TEXT metadata_json
        DATETIME submitted_at
        VARCHAR status "PENDING | ANALYZED | FAILED"
        VARCHAR sentiment "POSITIVE | NEGATIVE | NEUTRAL"
        VARCHAR category
        VARCHAR topic
        VARCHAR subtopic
        VARCHAR emotion
        VARCHAR urgency
        VARCHAR severity
        TEXT summary
        TEXT bug_description
        VARCHAR analysis_provider
        VARCHAR analysis_mode
        DOUBLE analysis_confidence
        DATETIME analyzed_at
        DATETIME created_at
        DATETIME updated_at
    }

    ISSUE_GROUP {
        BIGINT id PK
        BIGINT product_id FK
        VARCHAR title
        VARCHAR normalized_title UK "unique per product"
        TEXT description
        VARCHAR category
        VARCHAR priority "LOW | MEDIUM | HIGH | CRITICAL"
        DOUBLE priority_score
        VARCHAR status "OPEN | ACKNOWLEDGED | RESOLVED"
        BIGINT feedback_count
        BIGINT negative_count
        DOUBLE avg_severity
        VARCHAR dominant_severity
        DATETIME first_seen_at
        DATETIME last_seen_at
        DATETIME created_at
        DATETIME updated_at
    }

    FEEDBACK_ANALYSIS {
        BIGINT id PK
        BIGINT feedback_id FK
        VARCHAR provider "GEMINI | VERTEX_AI | LOCAL_ML | RULE_BASELINE"
        VARCHAR mode "LLM | ML | RULE_BASED"
        VARCHAR model_name
        BOOLEAN success
        VARCHAR error_message
        BIGINT latency_ms
        VARCHAR sentiment
        VARCHAR category
        VARCHAR topic
        VARCHAR subtopic
        VARCHAR emotion
        VARCHAR urgency
        VARCHAR severity
        TEXT summary
        TEXT bug_description
        TEXT feature_requests_json
        DOUBLE confidence
        TEXT raw_response
        BOOLEAN primary_analysis
        DATETIME created_at
        DATETIME updated_at
    }

    FEATURE_REQUEST {
        BIGINT id PK
        BIGINT product_id FK
        BIGINT feedback_id FK
        VARCHAR name
        VARCHAR normalized_key "unique per feedback"
        TEXT description
        VARCHAR sentiment
        VARCHAR urgency
        DATETIME created_at
        DATETIME updated_at
    }

    ANALYSIS_JOB {
        BIGINT id PK
        BIGINT product_id FK
        VARCHAR provider
        VARCHAR mode
        VARCHAR status "QUEUED | RUNNING | COMPLETED | PARTIAL | FAILED"
        VARCHAR scope
        INT batch_size
        INT total_items
        INT processed_items
        INT failed_items
        VARCHAR error_message
        BIGINT created_by FK
        DATETIME started_at
        DATETIME completed_at
        DATETIME created_at
        DATETIME updated_at
    }

    INGESTION_JOB {
        BIGINT id PK
        BIGINT product_id FK
        VARCHAR source_type
        VARCHAR file_name
        VARCHAR status "COMPLETED | PARTIAL | FAILED"
        INT total_records
        INT success_count
        INT duplicate_count
        INT failure_count
        TEXT report_json
        VARCHAR message
        BIGINT created_by FK
        DATETIME started_at
        DATETIME completed_at
        DATETIME created_at
        DATETIME updated_at
    }

    NOTIFICATION {
        BIGINT id PK
        BIGINT user_id FK
        BIGINT product_id FK
        VARCHAR type "ANOMALY | CRITICAL_ISSUE | INGESTION | ANALYSIS | INFO"
        VARCHAR title
        TEXT message
        VARCHAR severity
        BOOLEAN read_flag
        VARCHAR link
        DATETIME created_at
        DATETIME updated_at
    }

    AUDIT_LOG {
        BIGINT id PK
        BIGINT user_id FK
        VARCHAR action
        VARCHAR entity_type
        VARCHAR entity_id
        TEXT details
        VARCHAR ip_address
        DATETIME created_at
        DATETIME updated_at
    }

    AI_MODEL_RUN {
        BIGINT id PK
        VARCHAR provider
        VARCHAR model_name
        VARCHAR operation
        BOOLEAN success
        BIGINT latency_ms
        INT request_items
        INT success_items
        INT failure_items
        VARCHAR error_message
        DATETIME created_at
        DATETIME updated_at
    }
```

## Relationship summary

| Relationship | Cardinality | Meaning |
| --- | --- | --- |
| `users` ↔ `roles` | many-to-many via `user_roles` | A user has one or more roles. |
| `users` → `products` | one-to-many | A product is owned by exactly one user. |
| `products` → `feedback` | one-to-many | All feedback is scoped to a product. |
| `feedback_sources` → `feedback` | one-to-many | Each feedback item records its channel. |
| `issue_groups` → `feedback` | one-to-many | Feedback may be grouped under one issue. |
| `feedback` → `feedback_analysis` | one-to-many | Every analysis attempt is retained as history. |
| `feedback` → `feature_requests` | one-to-many | One feedback item can propose several features. |
| `products` → `analysis_jobs` | one-to-many | Batch analysis runs are product-scoped. |
| `products` → `ingestion_jobs` | one-to-many | Import history is product-scoped. |
| `users` → `notifications` | one-to-many | Notifications are delivered per user. |
| `users` → `audit_logs` | one-to-many | Security-relevant actions are recorded. |
| `ai_model_runs` | standalone | Provider telemetry, not linked by FK. |

## Important constraints

- `users.email` is globally unique.
- `products.public_key` is globally unique; `(owner_id, name)` is unique per owner.
- `feedback.(product_id, content_hash)` prevents duplicate imports within a product.
- `issue_groups.(product_id, normalized_title)` deduplicates issue clusters.
- `feature_requests.(feedback_id, normalized_key)` prevents duplicate feature rows.
- `feedback_sources.type` is unique — one row per channel.
- All foreign keys use `ON DELETE CASCADE` where the child cannot exist without
  its parent, and `ON DELETE SET NULL` for optional attribution
  (`feedback.issue_group_id`, `analysis_jobs.created_by`,
  `ingestion_jobs.created_by`, `audit_logs.user_id`).

See `DATABASE_DESIGN.md` for column definitions, indexes, and the physical
DDL in `database/01_schema.sql`.
