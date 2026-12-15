import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';

process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://user:pass@localhost:5432/testdb';
process.env.EBAY_VERIFICATION_TOKEN = 'test_verification_token_32_chars_min_123456';
process.env.EBAY_NOTIFICATION_ENDPOINT_URL =
  'https://ebay-backend.vercel.app/api/ebay/account-deletion';

import appDefault, { createApp } from '../app';
import { pool } from '../config/db';
import { env } from '../config/env';
import { computeChallengeResponse } from '../services/ebayDeletionService';

let server: http.Server;
let baseUrl: string;

const seenNotifications = new Set<string>();
const updatedAccounts: Array<{ id: string; anonymizedUserId: string }> = [];

const originalPoolConnect = pool.connect.bind(pool);
const originalVerificationToken = env.EBAY_VERIFICATION_TOKEN;
const originalEndpointUrl = env.EBAY_NOTIFICATION_ENDPOINT_URL;

before(async () => {
  env.EBAY_VERIFICATION_TOKEN = 'test_verification_token_32_chars_min_123456';
  env.EBAY_NOTIFICATION_ENDPOINT_URL =
    'https://ebay-backend.vercel.app/api/ebay/account-deletion';

  // Stub pool.connect for deterministic, non-destructive DB verification
  (pool as unknown as { connect: () => Promise<unknown> }).connect = async () => ({
    query: async (sql: string, params?: unknown[]) => {
      if (sql.includes('INSERT INTO ebay_deletion_notifications')) {
        const id = String(params?.[0]);
        if (seenNotifications.has(id)) {
          return { rowCount: 0, rows: [] };
        }
        seenNotifications.add(id);
        return { rowCount: 1, rows: [{ notification_id: id }] };
      }
      if (sql.includes('SELECT id FROM ebay_accounts')) {
        const candidates = (params?.[0] as string[]) ?? [];
        if (candidates.includes('target_user_123')) {
          return { rowCount: 1, rows: [{ id: '11111111-1111-4111-8111-111111111111' }] };
        }
        return { rowCount: 0, rows: [] };
      }
      if (sql.includes('UPDATE ebay_accounts')) {
        updatedAccounts.push({
          anonymizedUserId: String(params?.[0]),
          id: String(params?.[1]),
        });
        return { rowCount: 1, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    },
    release: () => {},
  });

  const app = createApp();
  server = app.listen(0);
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind test HTTP server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  env.EBAY_VERIFICATION_TOKEN = originalVerificationToken;
  env.EBAY_NOTIFICATION_ENDPOINT_URL = originalEndpointUrl;
  (pool as unknown as { connect: typeof pool.connect }).connect = originalPoolConnect;
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Vercel Export & Root Route Compatibility', () => {
  it('exports default Express function from src/app', () => {
    assert.equal(typeof appDefault, 'function');
  });

  it('returns 200 JSON on GET / without unexpected redirects', async () => {
    const res = await fetch(`${baseUrl}/`, { redirect: 'manual' });
    const body = (await res.json()) as { ok: boolean };
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
  });
});

describe('eBay Marketplace Account Deletion Endpoint (/api/ebay/account-deletion)', () => {
  it('1. returns 400 when challenge_code is missing', async () => {
    const res = await fetch(`${baseUrl}/api/ebay/account-deletion`);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.match(String(body.error), /challenge_code/i);
  });

  it('2. returns 500 when EBAY_VERIFICATION_TOKEN is missing without leaking secrets', async () => {
    const prevToken = env.EBAY_VERIFICATION_TOKEN;
    env.EBAY_VERIFICATION_TOKEN = '';
    try {
      const res = await fetch(
        `${baseUrl}/api/ebay/account-deletion?challenge_code=abc123`
      );
      const text = await res.text();
      assert.equal(res.status, 500);
      assert.ok(!text.includes(prevToken), 'Must never leak verification token');
    } finally {
      env.EBAY_VERIFICATION_TOKEN = prevToken;
    }
  });

  it('3. returns exact SHA-256(challengeCode + verificationToken + endpointURL) for valid GET', async () => {
    const challengeCode = 'ebay_challenge_xyz_987';
    const expectedHash = crypto
      .createHash('sha256')
      .update(
        challengeCode +
          env.EBAY_VERIFICATION_TOKEN +
          env.EBAY_NOTIFICATION_ENDPOINT_URL
      )
      .digest('hex');

    const res = await fetch(
      `${baseUrl}/api/ebay/account-deletion?challenge_code=${encodeURIComponent(challengeCode)}`,
      { redirect: 'manual' }
    );
    const body = (await res.json()) as { challengeResponse: string };

    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/json/);
    assert.equal(body.challengeResponse, expectedHash);
  });

  it('4. produces different SHA-256 hashes for incorrect challenge inputs', () => {
    const base = computeChallengeResponse(
      'challenge_A',
      env.EBAY_VERIFICATION_TOKEN,
      env.EBAY_NOTIFICATION_ENDPOINT_URL
    );
    const wrongChallenge = computeChallengeResponse(
      'challenge_B',
      env.EBAY_VERIFICATION_TOKEN,
      env.EBAY_NOTIFICATION_ENDPOINT_URL
    );
    const wrongEndpoint = computeChallengeResponse(
      'challenge_A',
      env.EBAY_VERIFICATION_TOKEN,
      'https://wrong.example.com/api/ebay/account-deletion'
    );

    assert.notEqual(base, wrongChallenge);
    assert.notEqual(base, wrongEndpoint);
  });

  it('5. processes valid POST notification and anonymizes matching account', async () => {
    const payload = {
      metadata: {
        topic: 'MARKETPLACE_ACCOUNT_DELETION',
        schemaVersion: '1.0',
        deprecated: false,
      },
      notification: {
        notificationId: 'notif-001',
        eventDate: '2026-12-16T00:00:00.000Z',
        publishDate: '2026-12-16T00:00:01.000Z',
        publishAttemptCount: 1,
        data: {
          username: 'target_seller',
          userId: 'target_user_123',
          eiasToken: 'mock_eias_token',
        },
      },
    };

    const res = await fetch(`${baseUrl}/api/ebay/account-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as {
      ok: boolean;
      duplicate: boolean;
      accountsAffected: number;
    };

    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.duplicate, false);
    assert.equal(body.accountsAffected, 1);
    assert.equal(updatedAccounts.length, 1);
    assert.match(updatedAccounts[0].anonymizedUserId, /^deleted_[0-9a-f]{16}$/);
  });

  it('6. returns 400 for malformed POST notification payload', async () => {
    const res = await fetch(`${baseUrl}/api/ebay/account-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metadata: { topic: 'WRONG_TOPIC' } }),
    });
    const body = (await res.json()) as Record<string, unknown>;

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it('7. handles duplicate POST notification idempotently', async () => {
    const payload = {
      metadata: {
        topic: 'MARKETPLACE_ACCOUNT_DELETION',
        schemaVersion: '1.0',
      },
      notification: {
        notificationId: 'notif-001',
        eventDate: '2026-12-16T00:00:00.000Z',
        publishDate: '2026-12-16T00:00:01.000Z',
        data: {
          userId: 'target_user_123',
        },
      },
    };

    const res = await fetch(`${baseUrl}/api/ebay/account-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as {
      ok: boolean;
      duplicate: boolean;
      accountsAffected: number;
    };

    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.duplicate, true);
    assert.equal(body.accountsAffected, 0);
  });
});
