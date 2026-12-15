import crypto from 'crypto';
import { z } from 'zod';
import { pool } from '../config/db';
import { env } from '../config/env';

export const ebayAccountDeletionPayloadSchema = z.object({
  metadata: z.object({
    topic: z.literal('MARKETPLACE_ACCOUNT_DELETION'),
    schemaVersion: z.string().min(1),
    deprecated: z.boolean().optional(),
  }),
  notification: z.object({
    notificationId: z.string().min(1),
    eventDate: z.string().min(1),
    publishDate: z.string().min(1),
    publishAttemptCount: z.number().int().nonnegative().optional(),
    data: z.object({
      username: z.string().min(1).optional(),
      userId: z.string().min(1),
      eiasToken: z.string().min(1).optional(),
    }),
  }),
});

export type EbayAccountDeletionPayload = z.infer<typeof ebayAccountDeletionPayloadSchema>;

/**
 * Computes eBay's required SHA-256 challenge response:
 * SHA-256(challengeCode + verificationToken + endpointURL)
 */
export function computeChallengeResponse(
  challengeCode: string,
  verificationToken: string,
  endpointUrl: string
): string {
  return crypto
    .createHash('sha256')
    .update(challengeCode)
    .update(verificationToken)
    .update(endpointUrl)
    .digest('hex');
}

export function resolveNotificationEndpointUrl(fallbackUrl: string): string {
  return env.EBAY_NOTIFICATION_ENDPOINT_URL || env.EBAY_DELETION_ENDPOINT || fallbackUrl;
}

export interface DeletionProcessResult {
  duplicate: boolean;
  accountsAffected: number;
}

/**
 * Idempotently records an eBay Marketplace Account Deletion notification and
 * anonymizes/clears any stored OAuth tokens and eBay user identifiers for matching accounts
 * while preserving non-PII aggregate business records.
 */
export async function processAccountDeletionNotification(
  payload: EbayAccountDeletionPayload
): Promise<DeletionProcessResult> {
  const { notification, metadata } = payload;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Idempotency guard: claim notificationId atomically
    const dedupInsert = await client.query(
      `INSERT INTO ebay_deletion_notifications (notification_id, topic, event_date, accounts_affected)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (notification_id) DO NOTHING
       RETURNING notification_id`,
      [notification.notificationId, metadata.topic, notification.eventDate]
    );

    if ((dedupInsert.rowCount ?? 0) === 0) {
      await client.query('COMMIT');
      return { duplicate: true, accountsAffected: 0 };
    }

    const candidates = [notification.data.userId];
    if (notification.data.username) {
      candidates.push(notification.data.username);
    }

    const matchingAccounts = await client.query(
      `SELECT id FROM ebay_accounts WHERE ebay_user_id = ANY($1::text[])`,
      [candidates]
    );

    let affected = 0;
    for (const row of matchingAccounts.rows) {
      const accountId = String(row.id);
      const anonymizedUserId = `deleted_${crypto
        .createHash('sha256')
        .update(accountId)
        .digest('hex')
        .slice(0, 16)}`;

      await client.query(
        `UPDATE ebay_accounts
         SET account_name = 'Deleted eBay Account',
             ebay_user_id = $1,
             status = 'disconnected',
             encrypted_access_token = NULL,
             encrypted_refresh_token = NULL,
             token_expires_at = NULL,
             refresh_token_expires_at = NULL,
             oauth_state = NULL,
             last_sync_error = NULL
         WHERE id = $2`,
        [anonymizedUserId, accountId]
      );

      await client.query(
        `INSERT INTO sync_logs (account_id, sync_type, status, message)
         VALUES ($1, 'manual', 'success', 'Account anonymized per eBay deletion notification')`,
        [accountId]
      );

      affected += 1;
    }

    if (affected > 0) {
      await client.query(
        `UPDATE ebay_deletion_notifications SET accounts_affected = $1 WHERE notification_id = $2`,
        [affected, notification.notificationId]
      );
    }

    await client.query('COMMIT');
    return { duplicate: false, accountsAffected: affected };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
