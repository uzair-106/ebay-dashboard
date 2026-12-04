-- seed.sql
-- Inserts 5 realistic sample eBay seller accounts with initial snapshots and sync logs.
-- Safe to run multiple times (skips existing ebay_user_id records).

WITH inserted_accounts AS (
    INSERT INTO ebay_accounts (
        account_name,
        ebay_user_id,
        marketplace,
        status,
        last_synced_at,
        created_at
    )
    VALUES
        ('TechVault UK', 'techvault_uk_01', 'EBAY_GB', 'connected', NOW() - INTERVAL '12 minutes', NOW() - INTERVAL '60 days'),
        ('AutoParts Direct', 'autoparts_direct_uk', 'EBAY_GB', 'connected', NOW() - INTERVAL '25 minutes', NOW() - INTERVAL '45 days'),
        ('HomeCraft Studio', 'homecraft_studio_de', 'EBAY_DE', 'connected', NOW() - INTERVAL '42 minutes', NOW() - INTERVAL '30 days'),
        ('SneakerHub Outlet', 'sneakerhub_outlet_us', 'EBAY_US', 'token_expired', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '90 days'),
        ('GadgetWarehouse Pro', 'gadget_warehouse_uk', 'EBAY_GB', 'sandbox_test', NOW() - INTERVAL '8 minutes', NOW() - INTERVAL '15 days')
    ON CONFLICT (ebay_user_id) DO NOTHING
    RETURNING id, ebay_user_id, last_synced_at
)
INSERT INTO account_snapshots (
    account_id,
    sales_today,
    sales_7d,
    sales_30d,
    sales_ytd,
    awaiting_dispatch,
    open_cases,
    open_returns,
    open_cancellations,
    defect_rate,
    cases_without_resolution_rate,
    late_shipment_rate,
    current_seller_level,
    projected_seller_level,
    is_at_risk,
    risk_reason,
    recorded_at
)
SELECT
    a.id,
    v.sales_today,
    v.sales_7d,
    v.sales_30d,
    v.sales_ytd,
    v.awaiting_dispatch,
    v.open_cases,
    v.open_returns,
    v.open_cancellations,
    v.defect_rate,
    v.cases_without_resolution_rate,
    v.late_shipment_rate,
    v.current_seller_level,
    v.projected_seller_level,
    v.is_at_risk,
    v.risk_reason,
    COALESCE(a.last_synced_at, NOW())
FROM inserted_accounts a
JOIN (
    VALUES
        (
            'techvault_uk_01',
            1842.50, 11490.00, 46820.75, 412500.00,
            18, 1, 3, 2,
            0.35, 0.12, 0.80,
            'Top Rated', 'Top Rated',
            FALSE, NULL
        ),
        (
            'autoparts_direct_uk',
            1265.00, 8920.40, 35410.00, 298450.20,
            27, 4, 6, 1,
            2.10, 0.45, 2.40,
            'Above Standard', 'Below Standard',
            TRUE, 'Defect rate at 2.1% (limit 2.0%)'
        ),
        (
            'homecraft_studio_de',
            640.80, 4120.00, 17950.60, 154300.00,
            9, 0, 2, 0,
            0.60, 0.00, 1.20,
            'Top Rated', 'Top Rated',
            FALSE, NULL
        ),
        (
            'sneakerhub_outlet_us',
            415.00, 3290.50, 14800.00, 189200.00,
            14, 3, 5, 2,
            1.45, 0.35, 4.20,
            'Above Standard', 'Below Standard',
            TRUE, 'Late shipment rate at 4.2% (limit 3.0%) & OAuth token expired'
        ),
        (
            'gadget_warehouse_uk',
            980.25, 6340.00, 24190.40, 112800.00,
            11, 1, 1, 1,
            0.85, 0.15, 1.50,
            'Above Standard', 'Top Rated',
            FALSE, NULL
        )
) AS v(
    ebay_user_id,
    sales_today, sales_7d, sales_30d, sales_ytd,
    awaiting_dispatch, open_cases, open_returns, open_cancellations,
    defect_rate, cases_without_resolution_rate, late_shipment_rate,
    current_seller_level, projected_seller_level,
    is_at_risk, risk_reason
) ON a.ebay_user_id = v.ebay_user_id;

INSERT INTO sync_logs (account_id, sync_type, status, message, created_at)
SELECT
    a.id,
    'seed',
    CASE WHEN a.status = 'token_expired' THEN 'failed' ELSE 'success' END,
    CASE
        WHEN a.status = 'token_expired'
            THEN 'Seeded account with expired token warning — re-authentication required'
        ELSE 'Initial seed snapshot loaded successfully'
    END,
    COALESCE(a.last_synced_at, NOW())
FROM ebay_accounts a
WHERE NOT EXISTS (
    SELECT 1 FROM sync_logs sl WHERE sl.account_id = a.id
);
