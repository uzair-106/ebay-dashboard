import crypto from 'crypto';
import { pool } from '../config/db';
import { env, isEbayOAuthConfigured } from '../config/env';
import { decryptToken, encryptToken } from '../utils/crypto';

export const EBAY_OAUTH_SCOPES = [
  'https://api.ebay.com/oauth/api_scope',
  'https://api.ebay.com/oauth/api_scope/sell.analytics.readonly',
  'https://api.ebay.com/oauth/api_scope/sell.fulfillment.readonly',
  'https://api.ebay.com/oauth/api_scope/sell.account.readonly',
];

export class OAuthNotConfiguredError extends Error {
  constructor() {
    super(
      'eBay OAuth credentials (EBAY_CLIENT_ID / EBAY_CLIENT_SECRET) are not configured in the backend environment.'
    );
    this.name = 'OAuthNotConfiguredError';
  }
}

export class OAuthFlowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OAuthFlowError';
  }
}

export class TokenRefreshError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TokenRefreshError';
  }
}

export function getEbayEndpoints() {
  const isSandbox = env.EBAY_ENV === 'sandbox';
  return {
    authBase: isSandbox
      ? 'https://auth.sandbox.ebay.com/oauth2/authorize'
      : 'https://auth.ebay.com/oauth2/authorize',
    tokenUrl: isSandbox
      ? 'https://api.sandbox.ebay.com/identity/v1/oauth2/token'
      : 'https://api.ebay.com/identity/v1/oauth2/token',
    identityUrl: isSandbox
      ? 'https://apiz.sandbox.ebay.com/commerce/identity/v1/user/'
      : 'https://apiz.ebay.com/commerce/identity/v1/user/',
    apiBase: isSandbox ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com',
  };
}

interface EbayTokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  token_type?: string;
}

async function requestEbayToken(params: URLSearchParams): Promise<EbayTokenResponse> {
  if (!isEbayOAuthConfigured()) {
    throw new OAuthNotConfiguredError();
  }

  const { tokenUrl } = getEbayEndpoints();
  const credentials = Buffer.from(`${env.EBAY_CLIENT_ID}:${env.EBAY_CLIENT_SECRET}`).toString(
    'base64'
  );

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || typeof data.access_token !== 'string') {
    const errMsg =
      typeof data.error_description === 'string'
        ? data.error_description
        : typeof data.error === 'string'
        ? data.error
        : `eBay token endpoint returned HTTP ${response.status}`;
    throw new OAuthFlowError(errMsg);
  }

  return {
    access_token: data.access_token,
    expires_in: Number(data.expires_in ?? 7200),
    refresh_token: typeof data.refresh_token === 'string' ? data.refresh_token : undefined,
    refresh_token_expires_in: data.refresh_token_expires_in
      ? Number(data.refresh_token_expires_in)
      : undefined,
  };
}

async function fetchEbayUserIdentity(accessToken: string): Promise<{
  ebayUserId: string;
  accountName: string;
  marketplace: string;
}> {
  const { identityUrl } = getEbayEndpoints();
  let res: Response;
  try {
    res = await fetch(identityUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'network error';
    throw new OAuthFlowError(`Could not verify the authorized eBay seller identity: ${reason}`);
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const reason =
      typeof data.errors === 'string'
        ? data.errors
        : typeof data.error === 'string'
          ? data.error
          : `HTTP ${res.status}`;
    throw new OAuthFlowError(`eBay identity verification failed: ${reason}`);
  }

  const userId = typeof data.userId === 'string' ? data.userId.trim() : '';
  if (!userId) {
    throw new OAuthFlowError(
      'eBay authorized the token but did not return a seller ID; the account was not connected.'
    );
  }
  if (typeof data.registrationMarketplaceId !== 'string' || !data.registrationMarketplaceId.trim()) {
    throw new OAuthFlowError(
      'eBay did not return the seller marketplace; the account was not connected.'
    );
  }

  const username = typeof data.username === 'string' ? data.username.trim() : '';
  return {
    ebayUserId: userId,
    accountName: username || `eBay Seller (${userId})`,
    marketplace: data.registrationMarketplaceId.trim(),
  };
}

export async function buildAuthorizationUrl(accountId?: string): Promise<{
  authUrl: string;
  state: string;
}> {
  if (!isEbayOAuthConfigured()) {
    throw new OAuthNotConfiguredError();
  }

  const state = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await pool.query('DELETE FROM ebay_oauth_states WHERE expires_at <= NOW()');

  if (accountId) {
    const res = await pool.query(
      `INSERT INTO ebay_oauth_states (state, account_id, expires_at)
       SELECT $1, id, $3 FROM ebay_accounts WHERE id = $2
       RETURNING state`,
      [state, accountId, expiresAt]
    );
    if (res.rowCount === 0) {
      throw new OAuthFlowError(`Account ${accountId} not found`);
    }
  } else {
    await pool.query(
      `INSERT INTO ebay_oauth_states (state, account_id, expires_at)
       VALUES ($1, NULL, $2)`,
      [state, expiresAt]
    );
  }

  const { authBase } = getEbayEndpoints();
  const url = new URL(authBase);
  url.searchParams.set('client_id', env.EBAY_CLIENT_ID);
  url.searchParams.set('redirect_uri', env.EBAY_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', EBAY_OAUTH_SCOPES.join(' '));
  url.searchParams.set('state', state);

  return { authUrl: url.toString(), state };
}

export async function exchangeCodeForTokens(
  code: string,
  state: string
): Promise<{ accountId: string; accountName: string; ebayUserId: string }> {
  if (!code) {
    throw new OAuthFlowError('Authorization code is required');
  }
  if (!state) {
    throw new OAuthFlowError('OAuth state parameter is required');
  }

  const stateRes = await pool.query(
    `DELETE FROM ebay_oauth_states
     WHERE state = $1 AND expires_at > NOW()
     RETURNING account_id`,
    [state]
  );
  if (stateRes.rowCount === 0) {
    await pool.query('DELETE FROM ebay_oauth_states WHERE state = $1', [state]);
    throw new OAuthFlowError('Invalid or expired OAuth state parameter; start authorization again.');
  }
  const targetAccountId = stateRes.rows[0].account_id
    ? String(stateRes.rows[0].account_id)
    : undefined;

  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: env.EBAY_REDIRECT_URI,
  });

  const tokenData = await requestEbayToken(params);
  if (!tokenData.refresh_token) {
    throw new OAuthFlowError(
      'eBay did not return a refresh token. Confirm the app scopes and re-authorize before connecting this seller.'
    );
  }
  const identity = await fetchEbayUserIdentity(tokenData.access_token);

  const now = new Date();
  const accessExpiresAt = new Date(now.getTime() + tokenData.expires_in * 1000);
  const refreshExpiresAt = new Date(
    now.getTime() + (tokenData.refresh_token_expires_in ?? 47304000) * 1000
  );

  const encryptedAccess = encryptToken(tokenData.access_token);
  const encryptedRefresh = tokenData.refresh_token
    ? encryptToken(tokenData.refresh_token)
    : null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let accountId: string;
    let accountName: string;
    let ebayUserId: string;

    if (targetAccountId) {
      const targetRes = await client.query(
        'SELECT id, ebay_user_id FROM ebay_accounts WHERE id = $1 FOR UPDATE',
        [targetAccountId]
      );
      if (targetRes.rowCount === 0) {
        throw new OAuthFlowError(`Account ${targetAccountId} not found`);
      }
      if (String(targetRes.rows[0].ebay_user_id) !== identity.ebayUserId) {
        throw new OAuthFlowError(
          'The authorized eBay seller does not match the account selected for connection.'
        );
      }

      const updateRes = await client.query(
        `UPDATE ebay_accounts
         SET status = 'connected',
             connection_mode = 'oauth',
             encrypted_access_token = $1,
             encrypted_refresh_token = COALESCE($2, encrypted_refresh_token),
             token_expires_at = $3,
             refresh_token_expires_at = $4,
             oauth_authorized_at = $6,
             oauth_state = NULL,
             last_sync_error = NULL
         WHERE id = $5
         RETURNING id, account_name, ebay_user_id`,
        [
          encryptedAccess,
          encryptedRefresh,
          accessExpiresAt,
          refreshExpiresAt,
          targetAccountId,
          now,
        ]
      );
      accountId = String(updateRes.rows[0].id);
      accountName = String(updateRes.rows[0].account_name);
      ebayUserId = String(updateRes.rows[0].ebay_user_id);
    } else {
      const upsertRes = await client.query(
        `INSERT INTO ebay_accounts (
          account_name, ebay_user_id, marketplace, status, connection_mode,
          encrypted_access_token, encrypted_refresh_token,
          token_expires_at, refresh_token_expires_at, oauth_authorized_at, oauth_state, last_sync_error
        ) VALUES ($1, $2, $3, 'connected', 'oauth', $4, $5, $6, $7, $8, NULL, NULL)
        ON CONFLICT (ebay_user_id) DO UPDATE SET
          status = 'connected',
          connection_mode = 'oauth',
          encrypted_access_token = EXCLUDED.encrypted_access_token,
          encrypted_refresh_token = COALESCE(EXCLUDED.encrypted_refresh_token, ebay_accounts.encrypted_refresh_token),
          token_expires_at = EXCLUDED.token_expires_at,
          refresh_token_expires_at = EXCLUDED.refresh_token_expires_at,
          oauth_authorized_at = EXCLUDED.oauth_authorized_at,
          oauth_state = NULL,
          last_sync_error = NULL
        RETURNING id, account_name, ebay_user_id`,
        [
          identity.accountName,
          identity.ebayUserId,
          identity.marketplace,
          encryptedAccess,
          encryptedRefresh,
          accessExpiresAt,
          refreshExpiresAt,
          now,
        ]
      );
      accountId = String(upsertRes.rows[0].id);
      accountName = String(upsertRes.rows[0].account_name);
      ebayUserId = String(upsertRes.rows[0].ebay_user_id);
    }

    await client.query(
      `INSERT INTO sync_logs (account_id, sync_type, status, message)
       VALUES ($1, 'oauth_init', 'success', $2)`,
      [accountId, `OAuth 2.0 connected (${env.EBAY_ENV})`]
    );

    await client.query('COMMIT');
    return { accountId, accountName, ebayUserId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getValidAccessToken(accountId: string): Promise<string> {
  const res = await pool.query(
    `SELECT id, encrypted_access_token, encrypted_refresh_token, token_expires_at, status
     FROM ebay_accounts
     WHERE id = $1`,
    [accountId]
  );

  if (res.rowCount === 0) {
    throw new OAuthFlowError(`Account ${accountId} not found`);
  }

  const row = res.rows[0];
  const fiveMinutesFromNow = Date.now() + 5 * 60 * 1000;

  if (
    row.encrypted_access_token &&
    row.token_expires_at &&
    new Date(row.token_expires_at).getTime() > fiveMinutesFromNow
  ) {
    return decryptToken(String(row.encrypted_access_token));
  }

  if (!row.encrypted_refresh_token) {
    const msg = 'No refresh token stored; re-authentication required.';
    await pool.query(
      `UPDATE ebay_accounts SET status = 'token_expired', last_sync_error = $1 WHERE id = $2`,
      [msg, accountId]
    );
    await pool.query(
      `INSERT INTO sync_logs (account_id, sync_type, status, message)
       VALUES ($1, 'token_refresh', 'failed', $2)`,
      [accountId, msg]
    );
    throw new TokenRefreshError(msg);
  }

  try {
    const refreshToken = decryptToken(String(row.encrypted_refresh_token));
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: EBAY_OAUTH_SCOPES.join(' '),
    });

    const refreshed = await requestEbayToken(params);
    const nextExpiresAt = new Date(Date.now() + refreshed.expires_in * 1000);
    const nextEncryptedAccess = encryptToken(refreshed.access_token);
    const nextEncryptedRefresh = refreshed.refresh_token
      ? encryptToken(refreshed.refresh_token)
      : null;

    await pool.query(
      `UPDATE ebay_accounts
       SET encrypted_access_token = $1,
           encrypted_refresh_token = COALESCE($2, encrypted_refresh_token),
           token_expires_at = $3,
           status = 'connected',
           last_sync_error = NULL
       WHERE id = $4`,
      [nextEncryptedAccess, nextEncryptedRefresh, nextExpiresAt, accountId]
    );

    await pool.query(
      `INSERT INTO sync_logs (account_id, sync_type, status, message)
       VALUES ($1, 'token_refresh', 'success', 'Access token refreshed automatically')`,
      [accountId]
    );

    return refreshed.access_token;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Token refresh failed';
    await pool.query(
      `UPDATE ebay_accounts SET status = 'token_expired', last_sync_error = $1 WHERE id = $2`,
      [message, accountId]
    );
    await pool.query(
      `INSERT INTO sync_logs (account_id, sync_type, status, message)
       VALUES ($1, 'token_refresh', 'failed', $2)`,
      [accountId, message]
    );
    throw new TokenRefreshError(message);
  }
}

export async function disconnectAccount(accountId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(
      `UPDATE ebay_accounts
       SET status = 'disconnected',
           encrypted_access_token = NULL,
           encrypted_refresh_token = NULL,
           token_expires_at = NULL,
           refresh_token_expires_at = NULL,
           oauth_authorized_at = NULL,
           oauth_state = NULL,
           last_sync_error = NULL
       WHERE id = $1
       RETURNING id`,
      [accountId]
    );

    if (res.rowCount === 0) {
      throw new OAuthFlowError(`Account ${accountId} not found`);
    }

    await client.query(
      `INSERT INTO sync_logs (account_id, sync_type, status, message)
       VALUES ($1, 'manual', 'success', 'Account disconnected and OAuth tokens cleared')`,
      [accountId]
    );

    await client.query(
      'UPDATE ebay_active_listings SET is_active = FALSE WHERE account_id = $1',
      [accountId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
