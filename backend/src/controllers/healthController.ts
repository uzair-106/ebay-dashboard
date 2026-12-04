import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/db';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const db = await checkDatabaseHealth();
  const statusCode = db.ok ? 200 : 503;

  res.status(statusCode).json({
    status: db.ok ? 'ok' : 'degraded',
    service: 'ebay-dashboard-backend',
    timestamp: new Date().toISOString(),
    database: {
      connected: db.ok,
      latency_ms: db.latencyMs,
      ...(db.error ? { error: db.error } : {}),
    },
  });
}
