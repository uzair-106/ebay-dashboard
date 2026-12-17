import { Router } from 'express';
import {
  getAccountDetail,
  getAccountProducts,
  getAccounts,
  postDisconnectAccount,
  postSyncAccount,
  postTestConnect,
} from '../controllers/accountsController';
import { getOverview } from '../controllers/dashboardController';
import {
  getAccountDeletionChallenge,
  getEbayAuthUrl,
  getEbayCallback,
  postAccountDeletionNotification,
  postExchangeCode,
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
router.get('/accounts/:id/products', getAccountProducts);
router.post('/accounts/:id/sync', postSyncAccount);
router.post('/accounts/:id/disconnect', postDisconnectAccount);

router.get('/ebay/auth-url', getEbayAuthUrl);
router.get('/ebay/callback', getEbayCallback);
router.post('/ebay/exchange-code', postExchangeCode);
router.get('/ebay/account-deletion', getAccountDeletionChallenge);
router.post('/ebay/account-deletion', postAccountDeletionNotification);

router.get('/sync/run-due', postRunDueSyncs);
router.post('/sync/run-due', postRunDueSyncs);

export default router;
