import { Router } from 'express';
import { authLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { loginSchema } from '../validators/auth';
import { protect, adminOnly } from '../middlewares/auth';
import * as ctrl from '../controllers/authController';
import { requirePermission } from '../middlewares/rbac';
import Service from '../models/Service';

const r = Router();

r.post('/login', authLimiter, validate(loginSchema), ctrl.login);

r.post('/refresh', ctrl.refresh);
r.post('/logout',  ctrl.logout);
r.post('/set-pin',    protect, adminOnly, ctrl.adminSetPin);
r.post('/verify-pin', protect, adminOnly, ctrl.adminVerifyPin);
r.post('/services', requirePermission('services:write'), Service.create);


export default r;