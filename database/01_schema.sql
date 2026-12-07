-- =============================================================================
-- FeedbackIQ - MySQL schema (DDL)
-- Target: MySQL 8.0+ / MariaDB 10.6+
-- Charset: utf8mb4, engine: InnoDB
--
-- This file is the canonical schema for the `mysql` Spring profile. It mirrors
-- the JPA entities under com.feedbackiq.domain. When running with
-- `spring.jpa.hibernate.ddl-auto=update` Hibernate can also create these tables,
-- but this script is provided for production-style provisioning and review.
--
-- Usage:
--   mysql -u root -p < database/01_schema.sql
-- =============================================================================

CREATE DATABASE IF NOT EXISTS feedbackiq
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE feedbackiq;

-- ---------------------------------------------------------------------------
-- roles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    name        VARCHAR(40)  NOT NULL,
    description VARCHAR(255) NULL,
    created_at  DATETIME(6)  NOT NULL,
    updated_at  DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    full_name     VARCHAR(120) NOT NULL,
    email         VARCHAR(190) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    enabled       TINYINT(1)   NOT NULL DEFAULT 1,
    last_login_at DATETIME(6)  NULL,
    created_at    DATETIME(6)  NOT NULL,
    updated_at    DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_users_email (email),
    KEY idx_users_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- user_roles (many-to-many join table)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_roles (
    user_id BIGINT NOT NULL,
    role_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, role_id),
    UNIQUE KEY uk_user_roles (user_id, role_id),
    KEY idx_user_roles_role (role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id               BIGINT        NOT NULL AUTO_INCREMENT,
    owner_id         BIGINT        NOT NULL,
    name             VARCHAR(150)  NOT NULL,
    description      VARCHAR(2000) NULL,
    category         VARCHAR(100)  NULL,
    industry         VARCHAR(100)  NULL,
    status           VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE',
    public_key       VARCHAR(36)   NOT NULL,
    auto_analyze     TINYINT(1)    NOT NULL DEFAULT 1,
    web_form_enabled TINYINT(1)    NOT NULL DEFAULT 1,
    demo_data        TINYINT(1)    NOT NULL DEFAULT 0,
    created_at       DATETIME(6)   NOT NULL,
    updated_at       DATETIME(6)   NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_products_public_key (public_key),
    UNIQUE KEY uk_products_owner_name (owner_id, name),
    KEY idx_products_status (status),
    KEY idx_products_created_at (created_at),
    CONSTRAINT fk_products_owner FOREIGN KEY (owner_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- feedback_sources
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback_sources (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    type        VARCHAR(40)  NOT NULL,
    name        VARCHAR(100) NOT NULL,
    description VARCHAR(500) NULL,
    active      TINYINT(1)   NOT NULL DEFAULT 1,
    created_at  DATETIME(6)  NOT NULL,
    updated_at  DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_sources_type (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- issue_groups (must precede feedback: feedback.issue_group_id FK)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS issue_groups (
    id               BIGINT        NOT NULL AUTO_INCREMENT,
    product_id       BIGINT        NOT NULL,
    title            VARCHAR(250)  NOT NULL,
    normalized_title VARCHAR(250)  NOT NULL,
    description      TEXT          NULL,
    category         VARCHAR(40)   NULL,
    priority         VARCHAR(20)   NOT NULL DEFAULT 'LOW',
    priority_score   DOUBLE        NOT NULL DEFAULT 0,
    status           VARCHAR(20)   NOT NULL DEFAULT 'OPEN',
    feedback_count   BIGINT        NOT NULL DEFAULT 0,
    negative_count   BIGINT        NOT NULL DEFAULT 0,
    avg_severity     DOUBLE        NOT NULL DEFAULT 0,
    dominant_severity VARCHAR(20)  NULL,
    first_seen_at    DATETIME(6)   NULL,
    last_seen_at     DATETIME(6)   NULL,
    created_at       DATETIME(6)   NOT NULL,
    updated_at       DATETIME(6)   NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_issue_product_title (product_id, normalized_title),
    KEY idx_issue_product_priority (product_id, priority),
    KEY idx_issue_status (status),
    CONSTRAINT fk_issue_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- feedback
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback (
    id                 BIGINT       NOT NULL AUTO_INCREMENT,
    product_id         BIGINT       NOT NULL,
    source_id          BIGINT       NOT NULL,
    issue_group_id     BIGINT       NULL,
    external_id        VARCHAR(150) NULL,
    author_name        VARCHAR(150) NULL,
    author_email       VARCHAR(200) NULL,
    rating             INT          NULL,
    language_code      VARCHAR(12)  NULL,
    original_text      TEXT         NOT NULL,
    cleaned_text       TEXT         NOT NULL,
    content_hash       VARCHAR(64)  NOT NULL,
    metadata_json      TEXT         NULL,
    submitted_at       DATETIME(6)  NOT NULL,
    status             VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    sentiment          VARCHAR(20)  NULL,
    category           VARCHAR(40)  NULL,
    topic              VARCHAR(180) NULL,
    subtopic           VARCHAR(180) NULL,
    emotion            VARCHAR(30)  NULL,
    urgency            VARCHAR(20)  NULL,
    severity           VARCHAR(20)  NULL,
    summary            TEXT         NULL,
    bug_description    TEXT         NULL,
    analysis_provider  VARCHAR(30)  NULL,
    analysis_mode      VARCHAR(20)  NULL,
    analysis_confidence DOUBLE      NULL,
    analyzed_at        DATETIME(6)  NULL,
    created_at         DATETIME(6)  NOT NULL,
    updated_at         DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_feedback_product_hash (product_id, content_hash),
    KEY idx_feedback_product_submitted (product_id, submitted_at),
    KEY idx_feedback_product_sentiment (product_id, sentiment),
    KEY idx_feedback_product_category (product_id, category),
    KEY idx_feedback_status (status),
    KEY idx_feedback_source (source_id),
    KEY idx_feedback_issue_group (issue_group_id),
    CONSTRAINT fk_feedback_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_feedback_source FOREIGN KEY (source_id) REFERENCES feedback_sources (id),
    CONSTRAINT fk_feedback_issue_group FOREIGN KEY (issue_group_id) REFERENCES issue_groups (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- feedback_analysis (analysis history per feedback record)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback_analysis (
    id                    BIGINT       NOT NULL AUTO_INCREMENT,
    feedback_id           BIGINT       NOT NULL,
    provider              VARCHAR(30)  NOT NULL,
    mode                  VARCHAR(20)  NOT NULL,
    model_name            VARCHAR(100) NULL,
    success               TINYINT(1)   NOT NULL,
    error_message         VARCHAR(500) NULL,
    latency_ms            BIGINT       NULL,
    sentiment             VARCHAR(20)  NULL,
    category              VARCHAR(40)  NULL,
    topic                 VARCHAR(180) NULL,
    subtopic              VARCHAR(180) NULL,
    emotion               VARCHAR(30)  NULL,
    urgency               VARCHAR(20)  NULL,
    severity              VARCHAR(20)  NULL,
    summary               TEXT         NULL,
    bug_description       TEXT         NULL,
    feature_requests_json TEXT         NULL,
    confidence            DOUBLE       NULL,
    raw_response          TEXT         NULL,
    primary_analysis      TINYINT(1)   NOT NULL DEFAULT 0,
    created_at            DATETIME(6)  NOT NULL,
    updated_at            DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_analysis_feedback (feedback_id, created_at),
    KEY idx_analysis_provider (provider),
    CONSTRAINT fk_analysis_feedback FOREIGN KEY (feedback_id) REFERENCES feedback (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- feature_requests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feature_requests (
    id             BIGINT       NOT NULL AUTO_INCREMENT,
    product_id     BIGINT       NOT NULL,
    feedback_id    BIGINT       NOT NULL,
    name           VARCHAR(200) NOT NULL,
    normalized_key VARCHAR(200) NOT NULL,
    description    TEXT         NULL,
    sentiment      VARCHAR(20)  NULL,
    urgency        VARCHAR(20)  NULL,
    created_at     DATETIME(6)  NOT NULL,
    updated_at     DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_feature_feedback_key (feedback_id, normalized_key),
    KEY idx_feature_product_key (product_id, normalized_key),
    KEY idx_feature_created (created_at),
    CONSTRAINT fk_feature_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_feature_feedback FOREIGN KEY (feedback_id) REFERENCES feedback (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- analysis_jobs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analysis_jobs (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    product_id      BIGINT       NOT NULL,
    provider        VARCHAR(30)  NOT NULL,
    mode            VARCHAR(20)  NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'QUEUED',
    scope           VARCHAR(30)  NOT NULL,
    batch_size      INT          NOT NULL DEFAULT 8,
    total_items     INT          NOT NULL DEFAULT 0,
    processed_items INT          NOT NULL DEFAULT 0,
    failed_items    INT          NOT NULL DEFAULT 0,
    error_message   VARCHAR(1000) NULL,
    created_by      BIGINT       NULL,
    started_at      DATETIME(6)  NULL,
    completed_at    DATETIME(6)  NULL,
    created_at      DATETIME(6)  NOT NULL,
    updated_at      DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_analysis_job_product (product_id, created_at),
    KEY idx_analysis_job_status (status),
    CONSTRAINT fk_analysis_job_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_analysis_job_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- ingestion_jobs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingestion_jobs (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    product_id      BIGINT       NOT NULL,
    source_type     VARCHAR(40)  NOT NULL,
    file_name       VARCHAR(255) NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'COMPLETED',
    total_records   INT          NOT NULL DEFAULT 0,
    success_count   INT          NOT NULL DEFAULT 0,
    duplicate_count INT          NOT NULL DEFAULT 0,
    failure_count   INT          NOT NULL DEFAULT 0,
    report_json     TEXT         NULL,
    message         VARCHAR(500) NULL,
    created_by      BIGINT       NULL,
    started_at      DATETIME(6)  NOT NULL,
    completed_at    DATETIME(6)  NULL,
    created_at      DATETIME(6)  NOT NULL,
    updated_at      DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_ingestion_product (product_id, created_at),
    KEY idx_ingestion_status (status),
    CONSTRAINT fk_ingestion_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT fk_ingestion_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    user_id    BIGINT       NOT NULL,
    product_id BIGINT       NULL,
    type       VARCHAR(30)  NOT NULL,
    title      VARCHAR(200) NOT NULL,
    message    TEXT         NULL,
    severity   VARCHAR(20)  NOT NULL DEFAULT 'LOW',
    read_flag  TINYINT(1)   NOT NULL DEFAULT 0,
    link       VARCHAR(300) NULL,
    created_at DATETIME(6)  NOT NULL,
    updated_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_notifications_user_read (user_id, read_flag),
    KEY idx_notifications_created (created_at),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_notifications_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- audit_logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    user_id     BIGINT       NULL,
    action      VARCHAR(80)  NOT NULL,
    entity_type VARCHAR(80)  NULL,
    entity_id   VARCHAR(80)  NULL,
    details     TEXT         NULL,
    ip_address  VARCHAR(60)  NULL,
    created_at  DATETIME(6)  NOT NULL,
    updated_at  DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_audit_created (created_at),
    KEY idx_audit_user (user_id),
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- ai_model_runs (provider call telemetry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_model_runs (
    id             BIGINT       NOT NULL AUTO_INCREMENT,
    provider       VARCHAR(30)  NOT NULL,
    model_name     VARCHAR(100) NULL,
    operation      VARCHAR(50)  NOT NULL,
    success        TINYINT(1)   NOT NULL,
    latency_ms     BIGINT       NULL,
    request_items  INT          NOT NULL DEFAULT 0,
    success_items  INT          NOT NULL DEFAULT 0,
    failure_items  INT          NOT NULL DEFAULT 0,
    error_message  VARCHAR(1000) NULL,
    created_at     DATETIME(6)  NOT NULL,
    updated_at     DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_model_run_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
