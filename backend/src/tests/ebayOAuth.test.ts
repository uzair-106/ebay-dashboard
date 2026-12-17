import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { pool } from '../config/db';
import { env } from '../config/env';
import { buildAuthorizationUrl, exchangeCodeForTokens } from '../services/ebayOAuthService';

const savedEnvironment = {
  clientId: env.EBAY_CLIENT_ID,
  clientSecret: env.EBAY_CLIENT_SECRET,
  redirectUri: env.EBAY_REDIRECT_URI,
  ebayEnvironment: env.EBAY_ENV,
  encryptionKey: env.ENCRYPTION_KEY,
};
const savedFetch = globalThis.fetch;
const savedPoolQuery = pool.query.bind(pool);
const savedPoolConnect = pool.connect.bind(pool);
const storedStates = new Set<string>();
let insertedAccounts = 0;
let omitSellerId = false;

const mockPool = pool as unknown as {
  query: (sql: string, values?: unknown[]) => Promise<{ rowCount: number; rows: unknown[] }>;
  connect: () => Promise<{
    query: (sql: string, values?: unknown[]) => Promise<{ rowCount: number; rows: unknown[] }>;
    release: () => void;
  }>;
};

before(() => {
  env.EBAY_CLIENT_ID = 'test-client-id';
  env.EBAY_CLIENT_SECRET = 'test-client-secret';
  env.EBAY_REDIRECT_URI = 'test-runame';
  env.EBAY_ENV = 'sandbox';
  env.ENCRYPTION_KEY = '11'.repeat(32);
  insertedAccounts = 0;
  omitSellerId = false;
  storedStates.clear();

  mockPool.query = async (sql, values) => {
    if (sql.includes('DELETE FROM ebay_oauth_states WHERE expires_at')) {
      return { rowCount: 0, rows: [] };
    }
    if (sql.includes('INSERT INTO ebay_oauth_states')) {
      const state = String(values?.[0]);
      storedStates.add(state);
      return { rowCount: 1, rows: [{ state }] };
    }
    if (sql.includes('DELETE FROM ebay_oauth_states') && sql.includes('RETURNING account_id')) {
      const state = String(values?.[0]);
      if (!storedStates.delete(state)) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [{ account_id: null }] };
    }
    return { rowCount: 0, rows: [] };
  };

  mockPool.connect = async () => ({
    query: async (sql) => {
      if (sql.includes('INSERT INTO ebay_accounts')) {
        insertedAccounts += 1;
        return {
          rowCount: 1,
          rows: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              account_name: 'verified-seller',
              ebay_user_id: 'seller-123',
            },
          ],
        };
      }
      return { rowCount: 1, rows: [] };
    },
    release: () => {},
  });

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/identity/v1/user/')) {
      return new Response(
        JSON.stringify({
          ...(omitSellerId ? {} : { userId: 'seller-123' }),
          username: 'verified-seller',
          registrationMarketplaceId: 'EBAY_US',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        access_token: 'access-token',
        refresh_token: 'refresh-token',
        expires_in: 7200,
        refresh_token_expires_in: 47304000,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
});

after(() => {
  env.EBAY_CLIENT_ID = savedEnvironment.clientId;
  env.EBAY_CLIENT_SECRET = savedEnvironment.clientSecret;
  env.EBAY_REDIRECT_URI = savedEnvironment.redirectUri;
  env.EBAY_ENV = savedEnvironment.ebayEnvironment;
  env.ENCRYPTION_KEY = savedEnvironment.encryptionKey;
  globalThis.fetch = savedFetch;
  mockPool.query = savedPoolQuery;
  mockPool.connect = savedPoolConnect;
});

describe('OAuth authorization persistence and identity verification', () => {
  it('stores callback state in PostgreSQL and connects only the verified seller', async () => {
    const { authUrl, state } = await buildAuthorizationUrl();
    assert.equal(new URL(authUrl).searchParams.get('state'), state);
    assert.ok(storedStates.has(state));

    const account = await exchangeCodeForTokens('authorization-code', state);

    assert.equal(account.ebayUserId, 'seller-123');
    assert.equal(account.accountName, 'verified-seller');
    assert.equal(insertedAccounts, 1);
    assert.equal(storedStates.has(state), false);
  });

  it('rejects a callback without state before exchanging the authorization code', async () => {
    await assert.rejects(
      exchangeCodeForTokens('authorization-code', ''),
      /OAuth state parameter is required/
    );
  });

  it('does not save a connected account when eBay does not return a seller ID', async () => {
    const { state } = await buildAuthorizationUrl();
    omitSellerId = true;
    await assert.rejects(
      exchangeCodeForTokens('authorization-code', state),
      /did not return a seller ID/
    );
    omitSellerId = false;
    assert.equal(insertedAccounts, 1);
  });
});
