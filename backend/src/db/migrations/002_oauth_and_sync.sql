-- 002_oauth_and_sync.sql
-- Phase 2: Real eBay OAuth 2.0, token refresh, sync cooldowns, and background scheduler support

ALTER TABLE ebay_accounts
    ADD COLUMN IF NOT EXISTS connection_mode VARCHAR(16) NOT NULL DEFAULT 'test'
        CHECK (connection_mode IN ('oauth', 'test')),
    ADD COLUMN IF NOT EXISTS oauth_state VARCHAR(255),
    ADD COLUMN IF NOT EXISTS refresh_token_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_sync_error TEXT,
    ADD COLUMN IF NOT EXISTS sync_cooldown_until TIMESTAMPTZ;

-- Ensure existing Phase 1 accounts without OAuth tokens remain in 'test' mode
UPDATE ebay_accounts
SET connection_mode = 'test'
WHERE encrypted_refresh_token IS NULL AND connection_mode IS DISTINCT FROM 'test';

-- Expand sync_logs constraints for OAuth & cooldown statuses
ALTER TABLE sync_logs
    DROP CONSTRAINT IF EXISTS sync_logs_sync_type_check,
    DROP CONSTRAINT IF EXISTS sync_logs_status_check;

ALTER TABLE sync_logs
    ADD CONSTRAINT sync_logs_sync_type_check
        CHECK (sync_type IN ('manual', 'scheduled', 'oauth_init', 'token_refresh', 'seed')),
    ADD CONSTRAINT sync_logs_status_check
        CHECK (status IN ('success', 'failed', 'skipped_cooldown'));

-- Indexes for due-account background sync queries and OAuth CSRF state lookup
CREATE INDEX IF NOT EXISTS idx_ebay_accounts_due_sync
    ON ebay_accounts (status, last_synced_at, token_expires_at);

CREATE INDEX IF NOT EXISTS idx_ebay_accounts_oauth_state
    ON ebay_accounts (oauth_state)
    WHERE oauth_state IS NOT NULL;
