import { Router } from 'express';
import { protect, userOnly, checkAccountStatus } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { bankingSchema } from '../validators/banking';
import * as ctrl from '../controllers/bankingController';

const r = Router();
r.use(protect, userOnly, checkAccountStatus);

r.post('/', moneyLimiter, validate(bankingSchema), ctrl.create);
r.get('/history', ctrl.history);

export default r;