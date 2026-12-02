import { Router } from 'express';
import { protect, userOnly,checkAccountStatus } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { drivePackSchema } from '../validators/drivePack';
import * as ctrl from '../controllers/drivePackController';

const r = Router();
r.use(protect, userOnly,checkAccountStatus);
r.get('/packages', ctrl.listPackages);
r.post('/purchase', moneyLimiter, validate(drivePackSchema), ctrl.purchase);
export default r;