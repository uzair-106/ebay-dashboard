import { pool } from '../config/db';
import { env } from '../config/env';
import { ebaySyncService } from '../services/ebaySyncService';

export interface SchedulerRunSummary {
  checked: number;
  synced: number;
  failed: number;
  ranAt: string;
  results: Array<{
    accountId: string;
    accountName: string;
    status: 'success' | 'failed';
    message: string;
  }>;
}

let schedulerTimer: NodeJS.Timeout | null = null;
let isRunning = false;
let lastRunSummary: SchedulerRunSummary | null = null;

export async function runDueAccountSyncs(): Promise<SchedulerRunSummary> {
  if (isRunning) {
    return (
      lastRunSummary ?? {
        checked: 0,
        synced: 0,
        failed: 0,
        ranAt: new Date().toISOString(),
        results: [],
      }
    );
  }

  isRunning = true;
  const results: SchedulerRunSummary['results'] = [];
  let synced = 0;
  let failed = 0;

  try {
    const dueRes = await pool.query(
      `SELECT id, account_name
       FROM ebay_accounts
       WHERE status IN ('connected', 'sandbox_test')
         AND (
           last_synced_at IS NULL
           OR last_synced_at <= NOW() - ($1::text || ' minutes')::interval
         )
       ORDER BY last_synced_at ASC NULLS FIRST`,
      [env.SYNC_INTERVAL_MINUTES]
    );

    for (const row of dueRes.rows) {
      const accountId = String(row.id);
      const accountName = String(row.account_name);
      try {
        const res = await ebaySyncService.syncAccount(accountId, 'scheduled');
        synced += 1;
        results.push({
          accountId,
          accountName,
          status: 'success',
          message: res.message,
        });
      } catch (err) {
        failed += 1;
        results.push({
          accountId,
          accountName,
          status: 'failed',
          message: err instanceof Error ? err.message : 'Scheduled sync failed',
        });
      }
    }

    lastRunSummary = {
      checked: dueRes.rowCount ?? 0,
      synced,
      failed,
      ranAt: new Date().toISOString(),
      results,
    };

    return lastRunSummary;
  } finally {
    isRunning = false;
  }
}

export function startSyncScheduler(): void {
  if (!env.ENABLE_BACKGROUND_CRON || schedulerTimer) {
    return;
  }

  const intervalMs = env.SYNC_INTERVAL_MINUTES * 60 * 1000;
  console.log(
    `[SyncScheduler] Background cron enabled (every ${env.SYNC_INTERVAL_MINUTES}m)`
  );

  schedulerTimer = setInterval(() => {
    runDueAccountSyncs().catch((err) => {
      console.error('[SyncScheduler] Run failed:', err);
    });
  }, intervalMs);
}

export function getSchedulerStatus() {
  return {
    enabled: env.ENABLE_BACKGROUND_CRON,
    running: isRunning,
    intervalMinutes: env.SYNC_INTERVAL_MINUTES,
    lastRun: lastRunSummary,
  };
}
