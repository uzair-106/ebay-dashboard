import { z } from 'zod';

const rawApiUrl =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000/api';
const API_BASE_URL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

export const AccountStatusSchema = z.enum([
  'connected',
  'token_expired',
  'disconnected',
  'sandbox_test',
]);

export const ConnectionModeSchema = z.enum(['oauth', 'test']);

export const SellerLevelSchema = z.enum([
  'Top Rated',
  'Above Standard',
  'Below Standard',
]);

export const AccountSnapshotSchema = z.object({
  id: z.string().uuid(),
  account_id: z.string().uuid(),
  sales_today: z.number(),
  sales_7d: z.number(),
  sales_30d: z.number(),
  sales_ytd: z.number(),
  awaiting_dispatch: z.number().int(),
  open_cases: z.number().int(),
  open_returns: z.number().int(),
  open_cancellations: z.number().int(),
  defect_rate: z.number(),
  cases_without_resolution_rate: z.number(),
  late_shipment_rate: z.number(),
  current_seller_level: SellerLevelSchema,
  projected_seller_level: SellerLevelSchema,
  is_at_risk: z.boolean(),
  risk_reason: z.string().nullable(),
  recorded_at: z.string(),
});

export const EbayAccountSchema = z.object({
  id: z.string().uuid(),
  account_name: z.string(),
  ebay_user_id: z.string(),
  marketplace: z.string(),
  status: AccountStatusSchema,
  connection_mode: ConnectionModeSchema.default('test'),
  oauth_authorized_at: z.string().nullable().optional(),
  token_expires_at: z.string().nullable(),
  refresh_token_expires_at: z.string().nullable().optional(),
  last_synced_at: z.string().nullable(),
  last_sync_error: z.string().nullable().optional(),
  sync_cooldown_until: z.string().nullable().optional(),
  created_at: z.string(),
});

export const AccountWithSnapshotSchema = EbayAccountSchema.extend({
  latest_snapshot: AccountSnapshotSchema.nullable(),
});

export const SyncLogSchema = z.object({
  id: z.string().uuid(),
  account_id: z.string().uuid(),
  sync_type: z.enum(['manual', 'scheduled', 'oauth_init', 'token_refresh', 'seed']),
  status: z.enum(['success', 'failed', 'skipped_cooldown']),
  message: z.string().nullable(),
  created_at: z.string(),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  timestamp: z.string(),
  database: z.object({
    connected: z.boolean(),
    latency_ms: z.number(),
    error: z.string().optional(),
  }),
});

export const SalesTrendPointSchema = z.object({
  label: z.string(),
  recorded_at: z.string(),
  sales_today: z.number(),
  sales_7d: z.number(),
  snapshot_count: z.number().int(),
});

export const DashboardOverviewSchema = z.object({
  totals: z.object({
    sales_today: z.number(),
    sales_7d: z.number(),
    sales_30d: z.number(),
    sales_ytd: z.number(),
    awaiting_dispatch: z.number().int(),
    active_accounts: z.number().int(),
  }),
  seller_level_distribution: z.object({
    top_rated: z.number().int(),
    above_standard: z.number().int(),
    below_standard: z.number().int(),
  }),
  at_risk_accounts: z.array(
    z.object({
      account_id: z.string().uuid(),
      account_name: z.string(),
      ebay_user_id: z.string(),
      marketplace: z.string(),
      current_seller_level: SellerLevelSchema,
      projected_seller_level: SellerLevelSchema,
      risk_reason: z.string().nullable(),
      defect_rate: z.number(),
      cases_without_resolution_rate: z.number(),
      late_shipment_rate: z.number(),
    })
  ),
  top_accounts_today: z.array(
    z.object({
      account_id: z.string().uuid(),
      account_name: z.string(),
      ebay_user_id: z.string(),
      marketplace: z.string(),
      status: AccountStatusSchema,
      sales_today: z.number(),
      sales_7d: z.number(),
      sales_30d: z.number(),
      sales_ytd: z.number(),
      awaiting_dispatch: z.number().int(),
      current_seller_level: SellerLevelSchema,
    })
  ),
  sales_trend: z.array(SalesTrendPointSchema),
});

export const AccountsListResponseSchema = z.object({
  accounts: z.array(AccountWithSnapshotSchema),
});

export const AccountDetailResponseSchema = z.object({
  account: EbayAccountSchema,
  latest_snapshot: AccountSnapshotSchema.nullable(),
  snapshot_history: z.array(AccountSnapshotSchema),
  sync_logs: z.array(SyncLogSchema),
});

export const ActiveEbayListingSchema = z.object({
  item_id: z.string(),
  title: z.string(),
  sku: z.string().nullable(),
  current_price: z.number().nullable(),
  currency: z.string().nullable(),
  quantity: z.number().nullable(),
  quantity_sold: z.number().nullable(),
  listing_url: z.string().nullable(),
});

export const AccountProductsResponseSchema = z.object({
  products: z.array(ActiveEbayListingSchema),
});

export const SyncResponseSchema = z.object({
  account_id: z.string().uuid(),
  skipped: z.boolean().optional(),
  cooldownRemainingSeconds: z.number().optional(),
  message: z.string(),
  last_synced_at: z.string().nullable(),
  snapshot: AccountSnapshotSchema.nullable(),
  sync_log: SyncLogSchema,
});

export const AuthUrlResponseSchema = z.object({
  authUrl: z.string().url(),
  state: z.string(),
});

export const SystemStatusSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.object({
    connected: z.boolean(),
    latency_ms: z.number(),
    error: z.string().optional(),
  }),
  oauth: z.object({
    configured: z.boolean(),
    environment: z.enum(['sandbox', 'production']),
    redirect_uri: z.string(),
    has_client_id: z.boolean(),
    has_client_secret: z.boolean(),
  }),
  sync: z.object({
    interval_minutes: z.number(),
    manual_cooldown_seconds: z.number(),
    scheduler: z.object({
      enabled: z.boolean(),
      running: z.boolean(),
      intervalMinutes: z.number(),
      lastRun: z
        .object({
          checked: z.number(),
          synced: z.number(),
          failed: z.number(),
          ranAt: z.string(),
        })
        .nullable(),
    }),
  }),
});

export const RunDueSyncsResponseSchema = z.object({
  checked: z.number(),
  synced: z.number(),
  failed: z.number(),
  ranAt: z.string(),
  results: z.array(
    z.object({
      accountId: z.string().uuid(),
      accountName: z.string(),
      status: z.enum(['success', 'failed']),
      message: z.string(),
    })
  ),
});

export const CreateTestAccountPayloadSchema = z.object({
  account_name: z.string().trim().min(2, 'Account name must be at least 2 characters'),
  ebay_user_id: z
    .string()
    .trim()
    .min(3, 'eBay User ID must be at least 3 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Only letters, numbers, ., _, and - are allowed'),
  marketplace: z.enum(['EBAY_GB', 'EBAY_US', 'EBAY_DE', 'EBAY_AU', 'EBAY_FR', 'EBAY_CA']),
  sales_today: z.coerce.number().min(0).optional(),
  awaiting_dispatch: z.coerce.number().int().min(0).optional(),
  current_seller_level: SellerLevelSchema.optional(),
  is_at_risk: z.boolean().optional(),
  risk_reason: z.string().trim().optional(),
});

export type AccountStatus = z.infer<typeof AccountStatusSchema>;
export type ConnectionMode = z.infer<typeof ConnectionModeSchema>;
export type SellerLevel = z.infer<typeof SellerLevelSchema>;
export type AccountSnapshot = z.infer<typeof AccountSnapshotSchema>;
export type EbayAccount = z.infer<typeof EbayAccountSchema>;
export type AccountWithSnapshot = z.infer<typeof AccountWithSnapshotSchema>;
export type SyncLog = z.infer<typeof SyncLogSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type DashboardOverview = z.infer<typeof DashboardOverviewSchema>;
export type SalesTrendPoint = z.infer<typeof SalesTrendPointSchema>;
export type AccountDetailResponse = z.infer<typeof AccountDetailResponseSchema>;
export type SyncResponse = z.infer<typeof SyncResponseSchema>;
export type CreateTestAccountPayload = z.infer<typeof CreateTestAccountPayloadSchema>;
export type SystemStatus = z.infer<typeof SystemStatusSchema>;
export type RunDueSyncsResponse = z.infer<typeof RunDueSyncsResponseSchema>;

async function fetchJson<T>(path: string, schema: z.ZodSchema<T>, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    let message =
      typeof data?.error === 'string' ? data.error : `Request failed with status ${res.status}`;
    if (data?.details && typeof data.details === 'object') {
      const firstField = Object.values(data.details).find(
        (v): v is string[] => Array.isArray(v) && v.length > 0
      );
      if (firstField?.[0]) {
        message = `${message}: ${firstField[0]}`;
      }
    }
    throw new Error(message);
  }

  return schema.parse(data);
}

export interface AccountsFilterParams {
  search?: string;
  status?: string;
  level?: string;
}

export const api = {
  getHealth: async (): Promise<HealthResponse> => {
    const res = await fetch(`${API_BASE_URL}/health`, { cache: 'no-store' });
    const data = await res.json();
    return HealthResponseSchema.parse(data);
  },

  getOverview: () => fetchJson('/dashboard/overview', DashboardOverviewSchema),

  getAccounts: (filters?: AccountsFilterParams) => {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.level && filters.level !== 'all') params.set('level', filters.level);
    const qs = params.toString();
    return fetchJson(`/accounts${qs ? `?${qs}` : ''}`, AccountsListResponseSchema);
  },

  getAccountDetail: (id: string) => fetchJson(`/accounts/${id}`, AccountDetailResponseSchema),

  getAccountProducts: (id: string) =>
    fetchJson(`/accounts/${id}/products`, AccountProductsResponseSchema),

  createTestAccount: (payload: CreateTestAccountPayload) =>
    fetchJson(
      '/accounts/test-connect',
      z.object({ account: AccountWithSnapshotSchema }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  syncAccount: (id: string) =>
    fetchJson(`/accounts/${id}/sync`, SyncResponseSchema, {
      method: 'POST',
    }),

  disconnectAccount: (id: string) =>
    fetchJson(
      `/accounts/${id}/disconnect`,
      z.object({ ok: z.boolean(), account_id: z.string(), status: z.string() }),
      { method: 'POST' }
    ),

  getEbayAuthUrl: (accountId?: string) =>
    fetchJson(
      `/ebay/auth-url${accountId ? `?accountId=${encodeURIComponent(accountId)}` : ''}`,
      AuthUrlResponseSchema
    ),

  getSystemStatus: async (): Promise<SystemStatus> => {
    const res = await fetch(`${API_BASE_URL}/system/status`, { cache: 'no-store' });
    const data = await res.json();
    return SystemStatusSchema.parse(data);
  },

  runDueSyncs: () =>
    fetchJson('/sync/run-due', RunDueSyncsResponseSchema, {
      method: 'POST',
    }),
};
