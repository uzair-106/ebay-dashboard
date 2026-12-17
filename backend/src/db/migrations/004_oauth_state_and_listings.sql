CREATE TABLE IF NOT EXISTS ebay_oauth_states (
    state VARCHAR(128) PRIMARY KEY,
    account_id UUID REFERENCES ebay_accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ebay_oauth_states_expires_at
    ON ebay_oauth_states (expires_at);

ALTER TABLE ebay_accounts
    ADD COLUMN IF NOT EXISTS oauth_authorized_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS ebay_active_listings (
    account_id UUID NOT NULL REFERENCES ebay_accounts(id) ON DELETE CASCADE,
    item_id VARCHAR(64) NOT NULL,
    title TEXT NOT NULL,
    sku VARCHAR(255),
    current_price NUMERIC(12, 2),
    currency VARCHAR(8),
    quantity INTEGER,
    quantity_sold INTEGER,
    listing_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_ebay_active_listings_account_active
    ON ebay_active_listings (account_id, is_active, last_seen_at DESC);
