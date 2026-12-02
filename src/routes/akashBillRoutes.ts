import { Router } from 'express';

import { akashBillSchema } from '../validators/akashBill';
import * as ctrl from '../controllers/akashBillController';
import { protect, userOnly } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';

const r = Router();
r.use(protect, userOnly);
r.post('/pay', moneyLimiter, validate(akashBillSchema), ctrl.pay);
r.get('/history', ctrl.history);
export default r;