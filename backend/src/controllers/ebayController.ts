import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import {
  computeChallengeResponse,
  ebayAccountDeletionPayloadSchema,
  processAccountDeletionNotification,
  resolveNotificationEndpointUrl,
} from '../services/ebayDeletionService';
import {
  buildAuthorizationUrl,
  exchangeCodeForTokens,
  OAuthFlowError,
  OAuthNotConfiguredError,
} from '../services/ebayOAuthService';
import { ebaySyncService } from '../services/ebaySyncService';

const exchangeCodeSchema = z.object({
  code: z.string().min(1, 'Authorization code is required'),
  state: z.string().optional(),
});

export async function getEbayAuthUrl(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const accountId =
      typeof req.query.accountId === 'string' && req.query.accountId.trim()
        ? req.query.accountId.trim()
        : undefined;

    const result = await buildAuthorizationUrl(accountId);
    res.json(result);
  } catch (err) {
    if (err instanceof OAuthNotConfiguredError) {
      res.status(400).json({ error: err.message, code: 'OAUTH_NOT_CONFIGURED' });
      return;
    }
    if (err instanceof OAuthFlowError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
}

export async function getEbayCallback(req: Request, res: Response): Promise<void> {
  const frontendBase = env.FRONTEND_URL.replace(/\/$/, '');
  const errorParam = typeof req.query.error === 'string' ? req.query.error : null;
  const errorDesc =
    typeof req.query.error_description === 'string' ? req.query.error_description : null;

  if (errorParam) {
    const msg = encodeURIComponent(errorDesc || errorParam);
    res.redirect(`${frontendBase}/accounts?oauth=error&message=${msg}`);
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;

  if (!code) {
    const msg = encodeURIComponent('Missing authorization code from eBay callback');
    res.redirect(`${frontendBase}/accounts?oauth=error&message=${msg}`);
    return;
  }

  try {
    const { accountId, accountName } = await exchangeCodeForTokens(code, state);

    // Trigger initial sync; if it fails (e.g. missing optional scopes), still mark OAuth connected
    try {
      await ebaySyncService.syncAccount(accountId, 'manual', { force: true });
    } catch (syncErr) {
      console.warn('Initial post-OAuth sync warning:', syncErr);
    }

    const nameParam = encodeURIComponent(accountName);
    res.redirect(`${frontendBase}/accounts?oauth=success&account=${nameParam}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OAuth callback failed';
    res.redirect(`${frontendBase}/accounts?oauth=error&message=${encodeURIComponent(message)}`);
  }
}

export async function postExchangeCode(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = exchangeCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const account = await exchangeCodeForTokens(parsed.data.code, parsed.data.state);
    await ebaySyncService.syncAccount(account.accountId, 'manual', { force: true }).catch(() => null);
    res.status(200).json({ ok: true, ...account });
  } catch (err) {
    if (err instanceof OAuthNotConfiguredError || err instanceof OAuthFlowError) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  }
}

/**
 * eBay Production Compliance: Marketplace Account Deletion/Closure Challenge (GET)
 * Computes SHA-256(challengeCode + verificationToken + endpointURL).
 */
export function getAccountDeletionChallenge(req: Request, res: Response): void {
  const challengeCode =
    typeof req.query.challenge_code === 'string' ? req.query.challenge_code.trim() : '';

  if (!challengeCode) {
    res.status(400).json({ success: false, error: 'Missing challenge_code query parameter' });
    return;
  }

  if (!env.EBAY_VERIFICATION_TOKEN) {
    res.status(500).json({
      success: false,
      error: 'Verification token is not configured on the server',
    });
    return;
  }

  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || req.protocol;
  const fallbackUrl = `${protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
  const endpointUrl = resolveNotificationEndpointUrl(fallbackUrl);

  const challengeResponse = computeChallengeResponse(
    challengeCode,
    env.EBAY_VERIFICATION_TOKEN,
    endpointUrl
  );

  res.status(200).type('application/json').json({ challengeResponse });
}

/**
 * eBay Production Compliance: Marketplace Account Deletion/Closure Webhook (POST)
 */
export async function postAccountDeletionNotification(
  req: Request,
  res: Response
): Promise<void> {
  const parsed = ebayAccountDeletionPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Invalid eBay account deletion notification payload',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const result = await processAccountDeletionNotification(parsed.data);
    res.status(200).json({
      ok: true,
      duplicate: result.duplicate,
      accountsAffected: result.accountsAffected,
    });
  } catch (err) {
    console.error('Failed to process eBay account deletion notification:', {
      notificationId: parsed.data.notification.notificationId,
      error: err instanceof Error ? err.message : 'Unknown error',
    });
    res.status(500).json({
      success: false,
      error: 'Failed to process account deletion notification',
    });
  }
}
