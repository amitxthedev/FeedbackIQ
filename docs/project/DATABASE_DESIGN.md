# Database Design

## Overview
FeedbackIQ stores users, roles, products, feedback, analysis results, issue/feature groupings, ingestion jobs, notifications, and audit/model-run records.

The canonical MySQL schema is in:
- `database/01_schema.sql`
- `database/02_indexes.sql`
- `database/03_seed.sql`

JPA entities are under `backend/src/main/java/com/feedbackiq/domain/`.

## Core Tables (from schema)
- `roles`, `users`, `user_roles` ? authentication and RBAC
- `products` ? product workspace owned by a user
- `feedback_sources` ? feedback source types
- `issue_groups` ? grouped recurring issues per product
- `feedback` ? feedback records (text, rating, source, status, timestamps)
- `feedback_analysis` ? sentiment/category/emotion/urgency/confidence/keywords/model metadata per feedback
- `feature_requests` ? grouped feature requests/themes
- `analysis_jobs` ? async/batch analysis tracking
- `ingestion_jobs` ? file/import ingestion tracking
- `ai_model_runs` ? AI/ML run metadata
- `notifications` ? user notifications
- `audit_logs` ? admin/audit events

## Key Relationships (high level)
- `users (1) -> (many) products`
- `users (many) <-> (many) roles` via `user_roles`
- `products (1) -> (many) feedback`
- `feedback (1) -> (0/1 or 1) feedback_analysis` (analysis records linked to feedback)
- `products (1) -> (many) issue_groups`
- `issue_groups (1) -> (many) feedback` (feedback may be linked to an issue group)
- `products (1) -> (many) feature_requests`
- `products (1) -> (many) analysis_jobs` / `ingestion_jobs`

## ER Diagram (Mermaid)

```mermaid
erDiagram
    USERS ||--o{ PRODUCTS : owns
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    PRODUCTS ||--o{ FEEDBACK : contains
    FEEDBACK_SOURCES ||--o{ FEEDBACK : provides
    PRODUCTS ||--o{ ISSUE_GROUPS : has
    ISSUE_GROUPS ||--o{ FEEDBACK : groups
    FEEDBACK ||--o{ FEEDBACK_ANALYSIS : analyzed_by
    PRODUCTS ||--o{ FEATURE_REQUESTS : has
    PRODUCTS ||--o{ ANALYSIS_JOBS : runs
    PRODUCTS ||--o{ INGESTION_JOBS : imports
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : triggers
```

## Notes / Validation Tasks
- The ER diagram above is a documentation-level summary; confirm exact cardinalities/constraints against `database/01_schema.sql` and JPA entities before using in final report.
- If schema changes, update this file and `docs/DATABASE_DESIGN.md`/ER diagram docs together.
