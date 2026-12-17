import { pool } from '../config/db';
import {
  AccountDetailResponse,
  AccountStatus,
  AccountWithSnapshot,
  ConnectionMode,
  DashboardOverviewResponse,
  EbayAccount,
  SellerLevel,
  SyncLog,
} from '../types/ebay';
import { encryptToken } from '../utils/crypto';
import { AccountNotFoundError, mapSnapshotRow } from './ebaySyncService';

export interface CreateTestAccountInput {
  account_name: string;
  ebay_user_id: string;
  marketplace: string;
  sales_today?: number;
  awaiting_dispatch?: number;
  current_seller_level?: SellerLevel;
  is_at_risk?: boolean;
  risk_reason?: string;
}

export class DuplicateAccountError extends Error {
  constructor(ebayUserId: string) {
    super(`An account with eBay User ID "${ebayUserId}" already exists.`);
    this.name = 'DuplicateAccountError';
  }
}

function mapAccountRow(row: Record<string, unknown>): EbayAccount {
  return {
    id: String(row.id),
    account_name: String(row.account_name),
    ebay_user_id: String(row.ebay_user_id),
    marketplace: String(row.marketplace),
    status: row.status as AccountStatus,
    connection_mode: (row.connection_mode as ConnectionMode) || 'test',
    oauth_authorized_at: row.oauth_authorized_at
      ? new Date(row.oauth_authorized_at as string | Date).toISOString()
      : null,
    token_expires_at: row.token_expires_at
      ? new Date(row.token_expires_at as string | Date).toISOString()
      : null,
    refresh_token_expires_at: row.refresh_token_expires_at
      ? new Date(row.refresh_token_expires_at as string | Date).toISOString()
      : null,
    last_synced_at: row.last_synced_at
      ? new Date(row.last_synced_at as string | Date).toISOString()
      : null,
    last_sync_error: row.last_sync_error ? String(row.last_sync_error) : null,
    sync_cooldown_until: row.sync_cooldown_until
      ? new Date(row.sync_cooldown_until as string | Date).toISOString()
      : null,
    created_at: new Date(row.created_at as string | Date).toISOString(),
  };
}

export async function getDashboardOverview(): Promise<DashboardOverviewResponse> {
  const { rows } = await pool.query(`
    SELECT
      a.id AS account_id,
      a.account_name,
      a.ebay_user_id,
      a.marketplace,
      a.status,
      s.sales_today,
      s.sales_7d,
      s.sales_30d,
      s.sales_ytd,
      s.awaiting_dispatch,
      s.defect_rate,
      s.cases_without_resolution_rate,
      s.late_shipment_rate,
      s.current_seller_level,
      s.projected_seller_level,
      s.is_at_risk,
      s.risk_reason
    FROM ebay_accounts a
    LEFT JOIN LATERAL (
      SELECT *
      FROM account_snapshots
      WHERE account_id = a.id
      ORDER BY recorded_at DESC
      LIMIT 1
    ) s ON TRUE
    WHERE a.status != 'disconnected'
  `);

  const totals = {
    sales_today: 0,
    sales_7d: 0,
    sales_30d: 0,
    sales_ytd: 0,
    awaiting_dispatch: 0,
    active_accounts: rows.length,
  };

  const sellerLevelDistribution = {
    top_rated: 0,
    above_standard: 0,
    below_standard: 0,
  };

  const atRiskAccounts: DashboardOverviewResponse['at_risk_accounts'] = [];
  const topAccounts: DashboardOverviewResponse['top_accounts_today'] = [];

  for (const row of rows) {
    const salesToday = Number(row.sales_today ?? 0);
    const sales7d = Number(row.sales_7d ?? 0);
    const sales30d = Number(row.sales_30d ?? 0);
    const salesYtd = Number(row.sales_ytd ?? 0);
    const awaitingDispatch = Number(row.awaiting_dispatch ?? 0);

    totals.sales_today += salesToday;
    totals.sales_7d += sales7d;
    totals.sales_30d += sales30d;
    totals.sales_ytd += salesYtd;
    totals.awaiting_dispatch += awaitingDispatch;

    const currentLevel = (row.current_seller_level as SellerLevel) || 'Above Standard';
    if (currentLevel === 'Top Rated') sellerLevelDistribution.top_rated += 1;
    else if (currentLevel === 'Below Standard') sellerLevelDistribution.below_standard += 1;
    else sellerLevelDistribution.above_standard += 1;

    if (row.is_at_risk) {
      atRiskAccounts.push({
        account_id: String(row.account_id),
        account_name: String(row.account_name),
        ebay_user_id: String(row.ebay_user_id),
        marketplace: String(row.marketplace),
        current_seller_level: currentLevel,
        projected_seller_level: (row.projected_seller_level as SellerLevel) || currentLevel,
        risk_reason: row.risk_reason ? String(row.risk_reason) : null,
        defect_rate: Number(row.defect_rate ?? 0),
        cases_without_resolution_rate: Number(row.cases_without_resolution_rate ?? 0),
        late_shipment_rate: Number(row.late_shipment_rate ?? 0),
      });
    }

    topAccounts.push({
      account_id: String(row.account_id),
      account_name: String(row.account_name),
      ebay_user_id: String(row.ebay_user_id),
      marketplace: String(row.marketplace),
      status: row.status as AccountStatus,
      sales_today: salesToday,
      sales_7d: sales7d,
      sales_30d: sales30d,
      sales_ytd: salesYtd,
      awaiting_dispatch: awaitingDispatch,
      current_seller_level: currentLevel,
    });
  }

  totals.sales_today = Math.round(totals.sales_today * 100) / 100;
  totals.sales_7d = Math.round(totals.sales_7d * 100) / 100;
  totals.sales_30d = Math.round(totals.sales_30d * 100) / 100;
  totals.sales_ytd = Math.round(totals.sales_ytd * 100) / 100;

  topAccounts.sort((a, b) => b.sales_today - a.sales_today);

  // Recent snapshot trend points grouped by hour/day for lightweight charting
  const trendRes = await pool.query(`
    SELECT
      date_trunc('hour', s.recorded_at) AS bucket,
      SUM(s.sales_today) AS sales_today,
      SUM(s.sales_7d) AS sales_7d,
      COUNT(*)::int AS snapshot_count
    FROM account_snapshots s
    JOIN ebay_accounts a ON a.id = s.account_id
    WHERE a.status != 'disconnected'
    GROUP BY bucket
    ORDER BY bucket DESC
    LIMIT 10
  `);

  const salesTrend = trendRes.rows
    .map((r) => {
      const iso = new Date(r.bucket as string | Date).toISOString();
      const d = new Date(iso);
      const label = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      return {
        label,
        recorded_at: iso,
        sales_today: Math.round(Number(r.sales_today ?? 0) * 100) / 100,
        sales_7d: Math.round(Number(r.sales_7d ?? 0) * 100) / 100,
        snapshot_count: Number(r.snapshot_count ?? 0),
      };
    })
    .reverse();

  return {
    totals,
    seller_level_distribution: sellerLevelDistribution,
    at_risk_accounts: atRiskAccounts,
    top_accounts_today: topAccounts.slice(0, 5),
    sales_trend: salesTrend,
  };
}

export interface ListAccountsFilter {
  search?: string;
  status?: string;
  level?: string;
}

export async function listAccounts(filter?: ListAccountsFilter): Promise<AccountWithSnapshot[]> {
  const { rows } = await pool.query(`
    SELECT
      a.*,
      row_to_json(s.*) AS latest_snapshot_json
    FROM ebay_accounts a
    LEFT JOIN LATERAL (
      SELECT *
      FROM account_snapshots
      WHERE account_id = a.id
      ORDER BY recorded_at DESC
      LIMIT 1
    ) s ON TRUE
    ORDER BY a.created_at DESC
  `);

  let mapped = rows.map((row) => ({
    ...mapAccountRow(row),
    latest_snapshot: row.latest_snapshot_json
      ? mapSnapshotRow(row.latest_snapshot_json as Record<string, unknown>)
      : null,
  }));

  if (filter?.search) {
    const q = filter.search.trim().toLowerCase();
    mapped = mapped.filter(
      (a) =>
        a.account_name.toLowerCase().includes(q) ||
        a.ebay_user_id.toLowerCase().includes(q) ||
        a.marketplace.toLowerCase().includes(q)
    );
  }

  if (filter?.status && filter.status !== 'all') {
    if (filter.status === 'test_mode') {
      mapped = mapped.filter((a) => a.connection_mode === 'test');
    } else {
      mapped = mapped.filter((a) => a.status === filter.status);
    }
  }

  if (filter?.level && filter.level !== 'all') {
    mapped = mapped.filter((a) => a.latest_snapshot?.current_seller_level === filter.level);
  }

  return mapped;
}

export async function getAccountById(id: string): Promise<AccountDetailResponse> {
  const accountRes = await pool.query('SELECT * FROM ebay_accounts WHERE id = $1', [id]);
  if (accountRes.rowCount === 0) {
    throw new AccountNotFoundError(id);
  }

  const snapshotRes = await pool.query(
    `SELECT * FROM account_snapshots
     WHERE account_id = $1
     ORDER BY recorded_at DESC
     LIMIT 12`,
    [id]
  );

  const logsRes = await pool.query(
    `SELECT * FROM sync_logs
     WHERE account_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [id]
  );

  const syncLogs: SyncLog[] = logsRes.rows.map((row) => ({
    id: String(row.id),
    account_id: String(row.account_id),
    sync_type: row.sync_type,
    status: row.status,
    message: row.message ? String(row.message) : null,
    created_at: new Date(row.created_at).toISOString(),
  }));

  const snapshotHistory = snapshotRes.rows.map((row) => mapSnapshotRow(row));

  return {
    account: mapAccountRow(accountRes.rows[0]),
    latest_snapshot: snapshotHistory[0] ?? null,
    snapshot_history: snapshotHistory,
    sync_logs: syncLogs,
  };
}

export async function createTestAccount(
  input: CreateTestAccountInput
): Promise<AccountWithSnapshot> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT id FROM ebay_accounts WHERE ebay_user_id = $1',
      [input.ebay_user_id]
    );
    if ((existing.rowCount ?? 0) > 0) {
      throw new DuplicateAccountError(input.ebay_user_id);
    }

    const now = new Date();
    const tokenExpiresAt = new Date(now.getTime() + 7200 * 1000);
    const encryptedAccessToken = encryptToken(`mock_access_${input.ebay_user_id}_${Date.now()}`);
    const encryptedRefreshToken = encryptToken(`mock_refresh_${input.ebay_user_id}_${Date.now()}`);

    const accountInsert = await client.query(
      `INSERT INTO ebay_accounts (
        account_name, ebay_user_id, marketplace, status,
        encrypted_access_token, encrypted_refresh_token, token_expires_at, last_synced_at
      ) VALUES ($1, $2, $3, 'sandbox_test', $4, $5, $6, $7)
      RETURNING *`,
      [
        input.account_name,
        input.ebay_user_id,
        input.marketplace,
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiresAt,
        now,
      ]
    );

    const account = mapAccountRow(accountInsert.rows[0]);
    const salesToday = input.sales_today ?? 320.0;
    const awaitingDispatch = input.awaiting_dispatch ?? 6;
    const currentLevel = input.current_seller_level ?? 'Above Standard';
    const isAtRisk = input.is_at_risk ?? false;
    const projectedLevel: SellerLevel = isAtRisk ? 'Below Standard' : currentLevel;
    const defectRate = isAtRisk ? 2.15 : 0.45;
    const lateRate = isAtRisk ? 3.4 : 1.1;
    const riskReason = isAtRisk
      ? input.risk_reason || 'Defect rate at 2.15% (limit 2.0%)'
      : null;

    const snapshotInsert = await client.query(
      `INSERT INTO account_snapshots (
        account_id, sales_today, sales_7d, sales_30d, sales_ytd,
        awaiting_dispatch, open_cases, open_returns, open_cancellations,
        defect_rate, cases_without_resolution_rate, late_shipment_rate,
        current_seller_level, projected_seller_level, is_at_risk, risk_reason, recorded_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12,
        $13, $14, $15, $16, $17
      ) RETURNING *`,
      [
        account.id,
        salesToday,
        Math.round(salesToday * 6.5 * 100) / 100,
        Math.round(salesToday * 24 * 100) / 100,
        Math.round(salesToday * 160 * 100) / 100,
        awaitingDispatch,
        isAtRisk ? 2 : 0,
        1,
        0,
        defectRate,
        0.1,
        lateRate,
        currentLevel,
        projectedLevel,
        isAtRisk,
        riskReason,
        now,
      ]
    );

    await client.query(
      `INSERT INTO sync_logs (account_id, sync_type, status, message, created_at)
       VALUES ($1, 'manual', 'success', $2, $3)`,
      [account.id, 'Sandbox test account connected with initial snapshot', now]
    );

    await client.query('COMMIT');

    return {
      ...account,
      latest_snapshot: mapSnapshotRow(snapshotInsert.rows[0]),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
