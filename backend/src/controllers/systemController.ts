import { NextFunction, Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/db';
import { env, isEbayOAuthConfigured } from '../config/env';
import { getSchedulerStatus, runDueAccountSyncs } from '../jobs/syncScheduler';

export async function getSystemStatus(_req: Request, res: Response): Promise<void> {
  const db = await checkDatabaseHealth();
  const scheduler = getSchedulerStatus();

  res.status(db.ok ? 200 : 503).json({
    status: db.ok ? 'ok' : 'degraded',
    database: {
      connected: db.ok,
      latency_ms: db.latencyMs,
      ...(db.error ? { error: db.error } : {}),
    },
    oauth: {
      configured: isEbayOAuthConfigured(),
      environment: env.EBAY_ENV,
      redirect_uri: env.EBAY_REDIRECT_URI,
      has_client_id: Boolean(env.EBAY_CLIENT_ID),
      has_client_secret: Boolean(env.EBAY_CLIENT_SECRET),
    },
    sync: {
      interval_minutes: env.SYNC_INTERVAL_MINUTES,
      manual_cooldown_seconds: env.MANUAL_SYNC_COOLDOWN_SECONDS,
      scheduler,
    },
  });
}

export async function postRunDueSyncs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (env.CRON_SECRET) {
      const authHeader = req.headers.authorization;
      if (authHeader !== `Bearer ${env.CRON_SECRET}`) {
        res.status(401).json({ success: false, error: 'Unauthorized cron trigger' });
        return;
      }
    }

    const summary = await runDueAccountSyncs();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}
