import { pool } from '../config/db';
import { env } from '../config/env';
import { runDueAccountSyncs } from './syncScheduler';

const intervalMs = env.SYNC_INTERVAL_MINUTES * 60 * 1000;
let timer: NodeJS.Timeout | null = null;

async function tick() {
  try {
    const summary = await runDueAccountSyncs();
    console.log(
      `[Worker] ${summary.ranAt} — checked=${summary.checked}, synced=${summary.synced}, failed=${summary.failed}`
    );
  } catch (err) {
    console.error('[Worker] Due sync run failed:', err);
  }
}

async function main() {
  console.log(
    `[Worker] Starting persistent eBay sync worker (interval: ${env.SYNC_INTERVAL_MINUTES}m)`
  );
  await tick();
  timer = setInterval(tick, intervalMs);
}

async function shutdown(signal: string) {
  console.log(`[Worker] Received ${signal}, shutting down cleanly...`);
  if (timer) clearInterval(timer);
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

main().catch((err) => {
  console.error('[Worker] Fatal startup error:', err);
  process.exit(1);
});
