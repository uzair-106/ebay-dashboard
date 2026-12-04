import { Router } from 'express';
import {
  getAccountDetail,
  getAccounts,
  postDisconnectAccount,
  postSyncAccount,
  postTestConnect,
} from '../controllers/accountsController';
import { getOverview } from '../controllers/dashboardController';
import {
  getEbayAuthUrl,
  getEbayCallback,
  getMarketplaceDeletionChallenge,
  postExchangeCode,
  postMarketplaceDeletionNotification,
} from '../controllers/ebayController';
import { getHealth } from '../controllers/healthController';
import { getSystemStatus, postRunDueSyncs } from '../controllers/systemController';

const router = Router();

router.get('/health', getHealth);
router.get('/system/status', getSystemStatus);
router.get('/dashboard/overview', getOverview);

router.get('/accounts', getAccounts);
router.post('/accounts/test-connect', postTestConnect);
router.get('/accounts/:id', getAccountDetail);
router.post('/accounts/:id/sync', postSyncAccount);
router.post('/accounts/:id/disconnect', postDisconnectAccount);

router.get('/ebay/auth-url', getEbayAuthUrl);
router.get('/ebay/callback', getEbayCallback);
router.post('/ebay/exchange-code', postExchangeCode);
router.get('/ebay/marketplace-deletion', getMarketplaceDeletionChallenge);
router.post('/ebay/marketplace-deletion', postMarketplaceDeletionNotification);

router.get('/sync/run-due', postRunDueSyncs);
router.post('/sync/run-due', postRunDueSyncs);

export default router;
