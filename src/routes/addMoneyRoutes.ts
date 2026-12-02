import { Router } from 'express';
import { addMoneySchema } from '../validators/addMoney';
import * as ctrl from '../controllers/addMoneyController';
import { protect, userOnly,checkAccountStatus } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';

const r = Router();
r.use(protect, userOnly,checkAccountStatus);
r.post('/', moneyLimiter, validate(addMoneySchema), ctrl.submit);
r.get('/my', ctrl.myRequests);

export default r;