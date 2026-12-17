export type AccountStatus = 'connected' | 'token_expired' | 'disconnected' | 'sandbox_test';

export type ConnectionMode = 'oauth' | 'test';

export type SellerLevel = 'Top Rated' | 'Above Standard' | 'Below Standard';

export type SyncType = 'manual' | 'scheduled' | 'oauth_init' | 'token_refresh' | 'seed';

export type SyncStatus = 'success' | 'failed' | 'skipped_cooldown';

export interface EbayAccount {
  id: string;
  account_name: string;
  ebay_user_id: string;
  marketplace: string;
  status: AccountStatus;
  connection_mode: ConnectionMode;
  oauth_authorized_at: string | null;
  token_expires_at: string | null;
  refresh_token_expires_at: string | null;
  last_synced_at: string | null;
  last_sync_error: string | null;
  sync_cooldown_until: string | null;
  created_at: string;
}

export interface ActiveEbayListing {
  item_id: string;
  title: string;
  sku: string | null;
  current_price: number | null;
  currency: string | null;
  quantity: number | null;
  quantity_sold: number | null;
  listing_url: string | null;
}

export interface AccountSnapshot {
  id: string;
  account_id: string;
  sales_today: number;
  sales_7d: number;
  sales_30d: number;
  sales_ytd: number;
  awaiting_dispatch: number;
  open_cases: number;
  open_returns: number;
  open_cancellations: number;
  defect_rate: number;
  cases_without_resolution_rate: number;
  late_shipment_rate: number;
  current_seller_level: SellerLevel;
  projected_seller_level: SellerLevel;
  is_at_risk: boolean;
  risk_reason: string | null;
  recorded_at: string;
}

export interface SyncLog {
  id: string;
  account_id: string;
  sync_type: SyncType;
  status: SyncStatus;
  message: string | null;
  created_at: string;
}

export interface AccountWithSnapshot extends EbayAccount {
  latest_snapshot: AccountSnapshot | null;
}

export interface AccountDetailResponse {
  account: EbayAccount;
  latest_snapshot: AccountSnapshot | null;
  snapshot_history: AccountSnapshot[];
  sync_logs: SyncLog[];
}

export interface SalesTrendPoint {
  label: string;
  recorded_at: string;
  sales_today: number;
  sales_7d: number;
  snapshot_count: number;
}

export interface DashboardOverviewResponse {
  totals: {
    sales_today: number;
    sales_7d: number;
    sales_30d: number;
    sales_ytd: number;
    awaiting_dispatch: number;
    active_accounts: number;
  };
  seller_level_distribution: {
    top_rated: number;
    above_standard: number;
    below_standard: number;
  };
  at_risk_accounts: Array<{
    account_id: string;
    account_name: string;
    ebay_user_id: string;
    marketplace: string;
    current_seller_level: SellerLevel;
    projected_seller_level: SellerLevel;
    risk_reason: string | null;
    defect_rate: number;
    cases_without_resolution_rate: number;
    late_shipment_rate: number;
  }>;
  top_accounts_today: Array<{
    account_id: string;
    account_name: string;
    ebay_user_id: string;
    marketplace: string;
    status: AccountStatus;
    sales_today: number;
    sales_7d: number;
    sales_30d: number;
    sales_ytd: number;
    awaiting_dispatch: number;
    current_seller_level: SellerLevel;
  }>;
  sales_trend: SalesTrendPoint[];
}
