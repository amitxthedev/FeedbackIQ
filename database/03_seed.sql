-- =============================================================================
-- FeedbackIQ - Baseline seed data
--
-- Seeds the two built-in roles and the ten built-in feedback sources.
-- These rows are also created by RoleInitializer / SourceInitializer on startup,
-- so this script is optional for a Spring-boot-managed database. It is provided
-- for environments where the schema is provisioned manually.
--
-- NOTE: Demo users and synthetic demo feedback are created ONLY by the Java
-- DemoDataSeeder when APP_DEMO_SEED=true (dev profile). They are deliberately
-- NOT inserted here so that a production database never receives synthetic
-- workspace data by accident.
--
-- Idempotent: uses INSERT ... ON DUPLICATE KEY UPDATE / INSERT IGNORE.
-- =============================================================================

USE feedbackiq;

-- ---------------------------------------------------------------------------
-- Built-in roles (matches RoleInitializer)
-- ---------------------------------------------------------------------------
INSERT INTO roles (name, description, created_at, updated_at)
VALUES
    ('ADMIN',           'Full system administrator',                UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('PRODUCT_MANAGER', 'Owns products and analyses feedback',      UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
ON DUPLICATE KEY UPDATE description = VALUES(description);

-- ---------------------------------------------------------------------------
-- Built-in feedback sources (matches SourceInitializer)
-- ---------------------------------------------------------------------------
INSERT INTO feedback_sources (type, name, description, active, created_at, updated_at)
VALUES
    ('CSV_UPLOAD',     'Csv upload',     'Feedback received through Csv upload.',    1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('EXCEL_UPLOAD',   'Excel upload',   'Feedback received through Excel upload.',  1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('MANUAL',         'Manual',         'Feedback received through Manual.',        1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('WEB_FORM',       'Web form',       'Feedback received through Web form.',      1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('REST_API',       'Rest api',       'Feedback received through Rest api.',      1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('PLAY_STORE',     'Play store',     'Feedback received through Play store.',    1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('SURVEY',         'Survey',         'Feedback received through Survey.',        1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('SOCIAL_MEDIA',   'Social media',   'Feedback received through Social media.',  1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('SAMPLE_DATASET', 'Sample dataset', 'Feedback received through Sample dataset.',1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)),
    ('OTHER',          'Other',          'Feedback received through Other.',         1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    description = VALUES(description),
    active = VALUES(active);
