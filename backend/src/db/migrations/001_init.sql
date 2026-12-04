-- 001_init.sql
-- Multi-Account eBay Seller Monitoring Schema (Neon PostgreSQL)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS ebay_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_name VARCHAR(255) NOT NULL,
    ebay_user_id VARCHAR(255) UNIQUE NOT NULL,
    marketplace VARCHAR(32) NOT NULL DEFAULT 'EBAY_GB',
    status VARCHAR(32) NOT NULL DEFAULT 'connected'
        CHECK (status IN ('connected', 'token_expired', 'disconnected', 'sandbox_test')),
    encrypted_access_token TEXT,
    encrypted_refresh_token TEXT,
    token_expires_at TIMESTAMPTZ,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS account_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES ebay_accounts(id) ON DELETE CASCADE,
    sales_today NUMERIC(12, 2) NOT NULL DEFAULT 0,
    sales_7d NUMERIC(12, 2) NOT NULL DEFAULT 0,
    sales_30d NUMERIC(12, 2) NOT NULL DEFAULT 0,
    sales_ytd NUMERIC(12, 2) NOT NULL DEFAULT 0,
    awaiting_dispatch INT NOT NULL DEFAULT 0,
    open_cases INT NOT NULL DEFAULT 0,
    open_returns INT NOT NULL DEFAULT 0,
    open_cancellations INT NOT NULL DEFAULT 0,
    defect_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    cases_without_resolution_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    late_shipment_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    current_seller_level VARCHAR(32) NOT NULL DEFAULT 'Above Standard'
        CHECK (current_seller_level IN ('Top Rated', 'Above Standard', 'Below Standard')),
    projected_seller_level VARCHAR(32) NOT NULL DEFAULT 'Above Standard'
        CHECK (projected_seller_level IN ('Top Rated', 'Above Standard', 'Below Standard')),
    is_at_risk BOOLEAN NOT NULL DEFAULT FALSE,
    risk_reason TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_snapshots_account_recorded
    ON account_snapshots (account_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS sync_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES ebay_accounts(id) ON DELETE CASCADE,
    sync_type VARCHAR(32) NOT NULL
        CHECK (sync_type IN ('manual', 'scheduled', 'seed')),
    status VARCHAR(32) NOT NULL
        CHECK (status IN ('success', 'failed')),
    message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_account_created
    ON sync_logs (account_id, created_at DESC);
