-- 003_account_deletion.sql
-- Durable idempotency log for eBay Marketplace Account Deletion notifications (no PII stored)

CREATE TABLE IF NOT EXISTS ebay_deletion_notifications (
    notification_id VARCHAR(255) PRIMARY KEY,
    topic VARCHAR(128) NOT NULL,
    event_date TIMESTAMPTZ,
    accounts_affected INT NOT NULL DEFAULT 0,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
