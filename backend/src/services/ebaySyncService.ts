import { pool } from '../config/db';
import { env } from '../config/env';
import {
  AccountSnapshot,
  ConnectionMode,
  SellerLevel,
  SyncLog,
  SyncType,
} from '../types/ebay';
import { getEbayEndpoints, getValidAccessToken } from './ebayOAuthService';
import { EbayApiError } from './ebayApiError';
import {
  fetchActiveEbayListings,
  replaceActiveListings,
} from './ebayListingsService';

export interface SyncResult {
  account_id: string;
  skipped?: boolean;
  cooldownRemainingSeconds?: number;
  message: string;
  last_synced_at: string | null;
  snapshot: AccountSnapshot | null;
  sync_log: SyncLog;
}

export interface SyncOptions {
  force?: boolean;
}

export interface EbaySyncService {
  syncAccount(accountId: string, triggerType?: SyncType, options?: SyncOptions): Promise<SyncResult>;
}

export class AccountNotFoundError extends Error {
  constructor(accountId: string) {
    super(`Account ${accountId} not found`);
    this.name = 'AccountNotFoundError';
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function evaluateRisk(
  defectRate: number,
  casesRate: number,
  lateShipmentRate: number
): { isAtRisk: boolean; riskReason: string | null; projectedLevel: SellerLevel } {
  const reasons: string[] = [];
  if (defectRate > 2.0) {
    reasons.push(`Defect rate at ${defectRate.toFixed(2)}% (limit 2.0%)`);
  }
  if (casesRate > 0.3) {
    reasons.push(`Cases without resolution at ${casesRate.toFixed(2)}% (limit 0.3%)`);
  }
  if (lateShipmentRate > 3.0) {
    reasons.push(`Late shipment rate at ${lateShipmentRate.toFixed(2)}% (limit 3.0%)`);
  }

  if (reasons.length > 0) {
    return {
      isAtRisk: true,
      riskReason: reasons.join('; '),
      projectedLevel: 'Below Standard',
    };
  }

  if (defectRate <= 0.5 && casesRate <= 0.2 && lateShipmentRate <= 2.0) {
    return {
      isAtRisk: false,
      riskReason: null,
      projectedLevel: 'Top Rated',
    };
  }

  return {
    isAtRisk: false,
    riskReason: null,
    projectedLevel: 'Above Standard',
  };
}

export function mapSnapshotRow(row: Record<string, unknown>): AccountSnapshot {
  return {
    id: String(row.id),
    account_id: String(row.account_id),
    sales_today: Number(row.sales_today),
    sales_7d: Number(row.sales_7d),
    sales_30d: Number(row.sales_30d),
    sales_ytd: Number(row.sales_ytd),
    awaiting_dispatch: Number(row.awaiting_dispatch),
    open_cases: Number(row.open_cases),
    open_returns: Number(row.open_returns),
    open_cancellations: Number(row.open_cancellations),
    defect_rate: Number(row.defect_rate),
    cases_without_resolution_rate: Number(row.cases_without_resolution_rate),
    late_shipment_rate: Number(row.late_shipment_rate),
    current_seller_level: row.current_seller_level as SellerLevel,
    projected_seller_level: row.projected_seller_level as SellerLevel,
    is_at_risk: Boolean(row.is_at_risk),
    risk_reason: row.risk_reason ? String(row.risk_reason) : null,
    recorded_at: new Date(row.recorded_at as string | Date).toISOString(),
  };
}

function mapSyncLogRow(row: Record<string, unknown>): SyncLog {
  return {
    id: String(row.id),
    account_id: String(row.account_id),
    sync_type: row.sync_type as SyncType,
    status: row.status as SyncLog['status'],
    message: row.message ? String(row.message) : null,
    created_at: new Date(row.created_at as string | Date).toISOString(),
  };
}

interface NormalizedMetrics {
  salesToday: number;
  sales7d: number;
  sales30d: number;
  salesYtd: number;
  awaitingDispatch: number;
  openCases: number;
  openReturns: number;
  openCancellations: number;
  defectRate: number;
  casesRate: number;
  lateRate: number;
  currentLevel: SellerLevel;
  projectedLevel: SellerLevel;
  isAtRisk: boolean;
  riskReason: string | null;
  logMessage: string;
}

interface EbayOrder {
  creationDate?: string;
  orderFulfillmentStatus?: string;
  pricingSummary?: { total?: { value?: string } };
}

export async function fetchRecentEbayOrders(
  accessToken: string,
  apiBase: string,
  createdAfter: string
): Promise<EbayOrder[]> {
  const pageSize = 200;
  const orders: EbayOrder[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const query = new URLSearchParams({
      limit: String(pageSize),
      offset: String(offset),
      filter: `creationdate:[${createdAfter}..]`,
    });

    let response: Response;
    try {
      response = await fetch(`${apiBase}/sell/fulfillment/v1/order?${query}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'network error';
      throw new EbayApiError(`Could not reach eBay Fulfillment API: ${reason}`);
    }

    if (response.status === 401) {
      throw new EbayApiError('eBay Fulfillment API rejected token (401 Unauthorized).');
    }
    if (!response.ok) {
      throw new EbayApiError(`eBay Fulfillment API failed (HTTP ${response.status}).`);
    }

    const responseBody = (await response.json().catch(() => ({}))) as {
      orders?: EbayOrder[];
    };
    const pageOrders = responseBody.orders ?? [];
    if (!Array.isArray(pageOrders)) {
      throw new EbayApiError('eBay Fulfillment API returned an invalid orders response.');
    }

    orders.push(...pageOrders);
    if (pageOrders.length < pageSize) {
      return orders;
    }
  }
}

async function fetchLiveEbayMetrics(
  accessToken: string,
  prev: Record<string, unknown> | undefined
): Promise<NormalizedMetrics> {
  const { apiBase } = getEbayEndpoints();

  // 1. Fulfillment orders (awaiting dispatch + recent order totals)
  let awaitingDispatch = prev ? Number(prev.awaiting_dispatch) : 0;
  let salesToday = prev ? Number(prev.sales_today) : 0;
  let sales7d = prev ? Number(prev.sales_7d) : 0;
  let sales30d = prev ? Number(prev.sales_30d) : 0;
  let salesYtd = prev ? Number(prev.sales_ytd) : 0;

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const notes: string[] = [];
  const orders = await fetchRecentEbayOrders(accessToken, apiBase, thirtyDaysAgo);
  const nowMs = Date.now();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  let calcToday = 0;
  let calc7d = 0;
  let calc30d = 0;
  let calcDispatch = 0;

  for (const order of orders) {
    const amount = Number(order.pricingSummary?.total?.value ?? 0);
    const createdMs = order.creationDate ? new Date(order.creationDate).getTime() : 0;
    calc30d += amount;
    if (createdMs >= nowMs - sevenDaysMs) calc7d += amount;
    if (createdMs >= startOfDay.getTime()) calcToday += amount;
    if (
      order.orderFulfillmentStatus === 'NOT_STARTED' ||
      order.orderFulfillmentStatus === 'IN_PROGRESS'
    ) {
      calcDispatch += 1;
    }
  }

  salesToday = round2(calcToday);
  sales7d = round2(calc7d);
  sales30d = round2(calc30d);
  salesYtd = round2(Math.max(salesYtd, calc30d));
  awaitingDispatch = calcDispatch;
  notes.push(`Fulfillment: ${orders.length} order(s)`);

  // 2. Seller Standards Profile (Analytics API)
  let defectRate = prev ? Number(prev.defect_rate) : 0;
  let casesRate = prev ? Number(prev.cases_without_resolution_rate) : 0;
  let lateRate = prev ? Number(prev.late_shipment_rate) : 0;
  let currentLevel: SellerLevel = prev
    ? (prev.current_seller_level as SellerLevel)
    : 'Above Standard';

  let standardsRes: Response;
  try {
    standardsRes = await fetch(`${apiBase}/sell/analytics/v1/seller_standards_profile`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'network error';
    throw new EbayApiError(`Could not reach the eBay Analytics API: ${reason}`);
  }

  if (standardsRes.ok) {
    const stdJson = (await standardsRes.json()) as {
      standardsProfiles?: Array<{
        standardsLevel?: string;
        metrics?: Array<{ metricKey?: string; value?: { value?: number } }>;
      }>;
    };
    const profile = stdJson.standardsProfiles?.[0];
    if (profile?.standardsLevel) {
      if (profile.standardsLevel === 'TOP_RATED') currentLevel = 'Top Rated';
      else if (profile.standardsLevel === 'BELOW_STANDARD') currentLevel = 'Below Standard';
      else currentLevel = 'Above Standard';
    }
    for (const m of profile?.metrics ?? []) {
      const val = Number(m.value?.value ?? 0);
      if (m.metricKey === 'TRANSACTION_DEFECT_RATE') defectRate = round2(val);
      if (m.metricKey === 'CLOSED_WITHOUT_SELLER_RESOLUTION_RATE') casesRate = round2(val);
      if (m.metricKey === 'LATE_SHIPMENT_RATE') lateRate = round2(val);
    }
    notes.push(`Analytics: ${currentLevel}`);
  } else {
    notes.push(`Analytics HTTP ${standardsRes.status}`);
  }

  const { isAtRisk, riskReason, projectedLevel } = evaluateRisk(defectRate, casesRate, lateRate);

  return {
    salesToday,
    sales7d,
    sales30d,
    salesYtd,
    awaitingDispatch,
    openCases: prev ? Number(prev.open_cases) : 0,
    openReturns: prev ? Number(prev.open_returns) : 0,
    openCancellations: prev ? Number(prev.open_cancellations) : 0,
    defectRate,
    casesRate,
    lateRate,
    currentLevel,
    projectedLevel,
    isAtRisk,
    riskReason,
    logMessage: `Live eBay OAuth sync completed (${notes.join(', ')})`,
  };
}

function simulateTestMetrics(
  prev: Record<string, unknown> | undefined,
  triggerType: SyncType
): NormalizedMetrics {
  const deltaToday = round2(35 + Math.random() * 185);
  const salesToday = round2((prev ? Number(prev.sales_today) : 450) + deltaToday);
  const sales7d = round2((prev ? Number(prev.sales_7d) : 3200) + deltaToday);
  const sales30d = round2((prev ? Number(prev.sales_30d) : 14500) + deltaToday);
  const salesYtd = round2((prev ? Number(prev.sales_ytd) : 95000) + deltaToday);

  const prevDispatch = prev ? Number(prev.awaiting_dispatch) : 8;
  const awaitingDispatch = Math.max(0, prevDispatch + Math.floor(Math.random() * 5) - 2);
  const openCases = prev ? Number(prev.open_cases) : 1;
  const openReturns = prev ? Number(prev.open_returns) : 2;
  const openCancellations = prev ? Number(prev.open_cancellations) : 0;

  const defectRate = prev ? Number(prev.defect_rate) : 0.65;
  const casesRate = prev ? Number(prev.cases_without_resolution_rate) : 0.1;
  const lateRate = prev ? Number(prev.late_shipment_rate) : 1.25;
  const currentLevel: SellerLevel = prev
    ? (prev.current_seller_level as SellerLevel)
    : 'Above Standard';

  const { isAtRisk, riskReason, projectedLevel } = evaluateRisk(defectRate, casesRate, lateRate);

  return {
    salesToday,
    sales7d,
    sales30d,
    salesYtd,
    awaitingDispatch,
    openCases,
    openReturns,
    openCancellations,
    defectRate,
    casesRate,
    lateRate,
    currentLevel,
    projectedLevel,
    isAtRisk,
    riskReason,
    logMessage: `Test-mode ${triggerType} sync completed (+£${deltaToday.toFixed(2)} today)`,
  };
}

export class HybridEbaySyncService implements EbaySyncService {
  async syncAccount(
    accountId: string,
    triggerType: SyncType = 'manual',
    options?: SyncOptions
  ): Promise<SyncResult> {
    const accountRes = await pool.query(
      `SELECT id, account_name, marketplace, status, connection_mode, last_synced_at, sync_cooldown_until
       FROM ebay_accounts
       WHERE id = $1`,
      [accountId]
    );

    if (accountRes.rowCount === 0) {
      throw new AccountNotFoundError(accountId);
    }

    const account = accountRes.rows[0];
    const prevRes = await pool.query(
      `SELECT * FROM account_snapshots
       WHERE account_id = $1
       ORDER BY recorded_at DESC
       LIMIT 1`,
      [accountId]
    );
    const prev = prevRes.rows[0];

    // 1. Cooldown protection for manual syncs
    if (
      triggerType === 'manual' &&
      !options?.force &&
      account.sync_cooldown_until &&
      new Date(account.sync_cooldown_until).getTime() > Date.now()
    ) {
      const remainingSeconds = Math.ceil(
        (new Date(account.sync_cooldown_until).getTime() - Date.now()) / 1000
      );
      const message = `Manual sync skipped: cooldown active (${remainingSeconds}s remaining)`;

      const logInsert = await pool.query(
        `INSERT INTO sync_logs (account_id, sync_type, status, message)
         VALUES ($1, 'manual', 'skipped_cooldown', $2)
         RETURNING *`,
        [accountId, message]
      );

      return {
        account_id: accountId,
        skipped: true,
        cooldownRemainingSeconds: remainingSeconds,
        message,
        last_synced_at: account.last_synced_at
          ? new Date(account.last_synced_at).toISOString()
          : null,
        snapshot: prev ? mapSnapshotRow(prev) : null,
        sync_log: mapSyncLogRow(logInsert.rows[0]),
      };
    }

    // 2. Fetch metrics based on connection_mode ('oauth' vs 'test')
    const mode = (account.connection_mode as ConnectionMode) || 'test';
    let metrics: NormalizedMetrics;

    try {
      if (mode === 'oauth') {
        const accessToken = await getValidAccessToken(accountId);
        const [liveMetrics, activeListings] = await Promise.all([
          fetchLiveEbayMetrics(accessToken, prev),
          fetchActiveEbayListings(accessToken, String(account.marketplace)),
        ]);
        await replaceActiveListings(accountId, activeListings);
        metrics = {
          ...liveMetrics,
          logMessage: `${liveMetrics.logMessage}; Active listings: ${activeListings.length}`,
        };
      } else {
        metrics = simulateTestMetrics(prev, triggerType);
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Sync failed';
      await pool.query(
        'UPDATE ebay_accounts SET last_sync_error = $1 WHERE id = $2',
        [errorMsg, accountId]
      );
      await pool.query(
        `INSERT INTO sync_logs (account_id, sync_type, status, message)
         VALUES ($1, $2, 'failed', $3)`,
        [accountId, triggerType, errorMsg]
      );
      throw err;
    }

    // 3. Persist snapshot, update account timestamps & cooldown, write sync log
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const now = new Date();
      const cooldownUntil = new Date(
        now.getTime() + env.MANUAL_SYNC_COOLDOWN_SECONDS * 1000
      );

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
          accountId,
          metrics.salesToday,
          metrics.sales7d,
          metrics.sales30d,
          metrics.salesYtd,
          metrics.awaitingDispatch,
          metrics.openCases,
          metrics.openReturns,
          metrics.openCancellations,
          metrics.defectRate,
          metrics.casesRate,
          metrics.lateRate,
          metrics.currentLevel,
          metrics.projectedLevel,
          metrics.isAtRisk,
          metrics.riskReason,
          now,
        ]
      );

      await client.query(
        `UPDATE ebay_accounts
         SET last_synced_at = $1,
             sync_cooldown_until = $2,
             last_sync_error = NULL
         WHERE id = $3`,
        [now, cooldownUntil, accountId]
      );

      const logInsert = await client.query(
        `INSERT INTO sync_logs (account_id, sync_type, status, message)
         VALUES ($1, $2, 'success', $3)
         RETURNING *`,
        [accountId, triggerType, metrics.logMessage]
      );

      await client.query('COMMIT');

      return {
        account_id: accountId,
        skipped: false,
        message: metrics.logMessage,
        last_synced_at: now.toISOString(),
        snapshot: mapSnapshotRow(snapshotInsert.rows[0]),
        sync_log: mapSyncLogRow(logInsert.rows[0]),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

export const ebaySyncService: EbaySyncService = new HybridEbaySyncService();
