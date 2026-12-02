// 📁 src/routes/walletRoutes.ts
import { Router } from 'express';
import { protect, userOnly,checkAccountStatus } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { sendMoneySchema } from '../validators/sendMoney';
import * as ctrl from '../controllers/walletController';

const r = Router();

r.use(protect, userOnly,checkAccountStatus);

// ── Wallet info ──
r.get('/', ctrl.getWallet);
r.get('/ledger', ctrl.getLedger);

// ── Send Money ──
r.post(
  '/send-money',
  moneyLimiter,
  validate(sendMoneySchema),
  ctrl.sendMoney,
);

export default r;