// 📁 src/routes/transactionRoutes.ts
import { Router } from 'express';
import { protect, userOnly,checkAccountStatus } from '../middlewares/auth';
import * as ctrl from '../controllers/transactionController';

const r = Router();

r.use(protect, userOnly,checkAccountStatus);

// ── User ──
r.post('/request', ctrl.createRequest);
r.get('/my', ctrl.getMyHistory);

export default r;