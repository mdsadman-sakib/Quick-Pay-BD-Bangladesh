// 📁 src/routes/rechargeRoutes.ts
import { Router } from 'express';
import { protect, userOnly,checkAccountStatus  } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { rechargeSchema } from '../validators/recharge';
import * as ctrl from '../controllers/rechargeController';           // ✅ ADD
import * as packCtrl from '../controllers/rechargePackageController';

const r = Router();

// ═════════════════════════════════════════════════════════════
// PUBLIC (logged-in users) — List active packages
//    GET /api/v1/recharge/packages?operator=gp
// ═════════════════════════════════════════════════════════════
r.get('/packages', protect, userOnly, packCtrl.listPackages);

// ═════════════════════════════════════════════════════════════
// USER — Recharge
// ═════════════════════════════════════════════════════════════
r.use(protect, userOnly,checkAccountStatus );

// POST /api/v1/recharge
r.post('/', moneyLimiter, validate(rechargeSchema), ctrl.create);

// GET /api/v1/recharge/history
r.get('/history', ctrl.history);

export default r;