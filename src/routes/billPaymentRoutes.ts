import { Router } from 'express';
import { protect, userOnly,checkAccountStatus  } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { billPaymentSchema } from '../validators/billPayment';
import * as ctrl from '../controllers/billPaymentController';

const r = Router();
r.use(protect, userOnly,checkAccountStatus );
r.post('/pay', moneyLimiter, validate(billPaymentSchema), ctrl.pay);
r.get('/history', ctrl.history);
export default r;