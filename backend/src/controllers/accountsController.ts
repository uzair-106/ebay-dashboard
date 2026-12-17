import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  createTestAccount,
  DuplicateAccountError,
  getAccountById,
  listAccounts,
} from '../services/accountService';
import { disconnectAccount, OAuthFlowError, TokenRefreshError } from '../services/ebayOAuthService';
import { AccountNotFoundError, ebaySyncService } from '../services/ebaySyncService';
import { listActiveListings } from '../services/ebayListingsService';
import { EbayApiError } from '../services/ebayApiError';

const uuidParamSchema = z.string().uuid('Invalid account ID format (expected UUID)');

const testConnectSchema = z.object({
  account_name: z.string().trim().min(2, 'Account name must be at least 2 characters').max(120),
  ebay_user_id: z
    .string()
    .trim()
    .min(3, 'eBay User ID must be at least 3 characters')
    .max(120)
    .regex(/^[a-zA-Z0-9._-]+$/, 'eBay User ID may only contain letters, numbers, ., _, and -'),
  marketplace: z
    .enum(['EBAY_GB', 'EBAY_US', 'EBAY_DE', 'EBAY_AU', 'EBAY_FR', 'EBAY_CA'])
    .default('EBAY_GB'),
  sales_today: z.coerce.number().min(0).max(1000000).optional(),
  awaiting_dispatch: z.coerce.number().int().min(0).max(100000).optional(),
  current_seller_level: z.enum(['Top Rated', 'Above Standard', 'Below Standard']).optional(),
  is_at_risk: z.boolean().optional(),
  risk_reason: z.string().trim().max(300).optional(),
});

export async function getAccounts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const level = typeof req.query.level === 'string' ? req.query.level : undefined;

    const accounts = await listAccounts({ search, status, level });
    res.json({ accounts });
  } catch (err) {
    next(err);
  }
}

export async function getAccountDetail(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsedId = uuidParamSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({
        success: false,
        error: parsedId.error.issues[0]?.message ?? 'Invalid account ID',
      });
      return;
    }

    const detail = await getAccountById(parsedId.data);
    res.json(detail);
  } catch (err) {
    if (err instanceof AccountNotFoundError) {
      res.status(404).json({ success: false, error: err.message });
      return;
    }
    next(err);
  }
}

export async function getAccountProducts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsedId = uuidParamSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({
        success: false,
        error: parsedId.error.issues[0]?.message ?? 'Invalid account ID',
      });
      return;
    }

    await getAccountById(parsedId.data);
    const products = await listActiveListings(parsedId.data);
    res.json({ products });
  } catch (err) {
    if (err instanceof AccountNotFoundError) {
      res.status(404).json({ success: false, error: err.message });
      return;
    }
    next(err);
  }
}

export async function postTestConnect(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = testConnectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const created = await createTestAccount(parsed.data);
    res.status(201).json({ account: created });
  } catch (err) {
    if (err instanceof DuplicateAccountError) {
      res.status(409).json({ success: false, error: err.message });
      return;
    }
    next(err);
  }
}

export async function postSyncAccount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsedId = uuidParamSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({
        success: false,
        error: parsedId.error.issues[0]?.message ?? 'Invalid account ID',
      });
      return;
    }

    const force = req.query.force === 'true' || req.body?.force === true;
    const result = await ebaySyncService.syncAccount(parsedId.data, 'manual', { force });
    res.json(result);
  } catch (err) {
    if (err instanceof AccountNotFoundError) {
      res.status(404).json({ success: false, error: err.message });
      return;
    }
    if (err instanceof TokenRefreshError) {
      res.status(401).json({ success: false, error: err.message, code: 'TOKEN_EXPIRED' });
      return;
    }
    if (err instanceof EbayApiError) {
      res.status(502).json({ success: false, error: err.message, code: 'EBAY_API_ERROR' });
      return;
    }
    next(err);
  }
}

export async function postDisconnectAccount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsedId = uuidParamSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({
        success: false,
        error: parsedId.error.issues[0]?.message ?? 'Invalid account ID',
      });
      return;
    }

    await disconnectAccount(parsedId.data);
    res.json({ ok: true, account_id: parsedId.data, status: 'disconnected' });
  } catch (err) {
    if (err instanceof OAuthFlowError) {
      res.status(404).json({ success: false, error: err.message });
      return;
    }
    next(err);
  }
}
