import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

// Support TOKEN_ENCRYPTION_KEY alias if provided instead of ENCRYPTION_KEY
if (!process.env.ENCRYPTION_KEY && process.env.TOKEN_ENCRYPTION_KEY) {
  process.env.ENCRYPTION_KEY = process.env.TOKEN_ENCRYPTION_KEY;
}

const DEFAULT_DEV_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required (Neon PostgreSQL connection string)'),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be a 64-character hex string (32 bytes)')
    .default(DEFAULT_DEV_KEY),

  // eBay OAuth 2.0 (optional initially so test mode works before live credentials are added)
  EBAY_CLIENT_ID: z.string().trim().optional().default(''),
  EBAY_CLIENT_SECRET: z.string().trim().optional().default(''),
  // This is the eBay-configured RuName, not the backend callback URL.
  EBAY_REDIRECT_URI: z
    .string()
    .trim()
    .optional()
    .default(''),
  EBAY_ENV: z
    .string()
    .trim()
    .toLowerCase()
    .default('production')
    .pipe(z.enum(['sandbox', 'production'])),

  // Sync & Scheduler Config
  SYNC_INTERVAL_MINUTES: z.coerce.number().int().positive().default(30),
  MANUAL_SYNC_COOLDOWN_SECONDS: z.coerce.number().int().min(0).default(120),
  ENABLE_BACKGROUND_CRON: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  // Optional secret for securing /api/sync/run-due in production (e.g., Vercel Cron)
  CRON_SECRET: z.string().trim().optional().default(''),

  // Optional eBay Production compliance (Marketplace Account Deletion Notification)
  EBAY_VERIFICATION_TOKEN: z.string().trim().optional().default(''),
  EBAY_NOTIFICATION_ENDPOINT_URL: z.string().trim().optional().default(''),
  EBAY_DELETION_ENDPOINT: z.string().trim().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === 'production' &&
  parsed.data.ENCRYPTION_KEY === DEFAULT_DEV_KEY
) {
  console.error(
    'SECURITY ERROR: ENCRYPTION_KEY (or TOKEN_ENCRYPTION_KEY) must not use the default development key in production.'
  );
  process.exit(1);
}

export const env = parsed.data;

export function isEbayOAuthConfigured(): boolean {
  return Boolean(env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET && env.EBAY_REDIRECT_URI);
}
