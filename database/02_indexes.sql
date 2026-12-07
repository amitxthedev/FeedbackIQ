-- =============================================================================
-- FeedbackIQ - Additional indexes
--
-- The primary and foreign-key indexes are created in 01_schema.sql. This file
-- adds composite/secondary indexes that are useful for the read patterns used
-- by the analytics, issue-grouping and assistant services. Every statement uses
-- `IF NOT EXISTS` semantics via a guarded procedure so the script is safe to
-- re-run on MySQL 8.0.
-- =============================================================================

USE feedbackiq;

DROP PROCEDURE IF EXISTS add_index_if_missing;

DELIMITER $$
CREATE PROCEDURE add_index_if_missing(
    IN p_table VARCHAR(64),
    IN p_index VARCHAR(64),
    IN p_columns VARCHAR(255)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.statistics
        WHERE table_schema = DATABASE()
          AND table_name = p_table
          AND index_name = p_index
    ) THEN
        SET @ddl = CONCAT('CREATE INDEX `', p_index, '` ON `', p_table, '` (', p_columns, ')');
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$
DELIMITER ;

-- Analytics: trend queries filter by product and range over submitted_at.
CALL add_index_if_missing('feedback', 'idx_feedback_product_submitted_status',
    '`product_id`, `submitted_at`, `status`');

-- Issue rebuild: grouping by product + category.
CALL add_index_if_missing('feedback', 'idx_feedback_product_category_sentiment',
    '`product_id`, `category`, `sentiment`');

-- Feature request aggregation by product + recency.
CALL add_index_if_missing('feature_requests', 'idx_feature_product_created',
    '`product_id`, `created_at`');

-- Provider comparison on stored analysis history.
CALL add_index_if_missing('feedback_analysis', 'idx_analysis_feedback_provider_success',
    '`feedback_id`, `provider`, `success`');

-- Admin audit filtering by action.
CALL add_index_if_missing('audit_logs', 'idx_audit_action_created',
    '`action`, `created_at`');

DROP PROCEDURE IF EXISTS add_index_if_missing;
