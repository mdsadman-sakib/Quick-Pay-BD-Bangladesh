import { Router } from 'express';
import * as ctrl from '../controllers/authController';
import { validate } from '../middlewares/validate';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  createAdminSchema,
  updateProfileSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  forgotPinSchema,
  resetPinSchema,
} from '../validators/auth';
import { protect, adminOnly, userOnly } from '../middlewares/auth';

const router = Router();

// ─── Auth ───
router.post('/register', validate(registerSchema), ctrl.register);
router.post('/login', validate(loginSchema), ctrl.login);
router.post('/refresh', validate(refreshSchema), ctrl.refresh);
router.post('/logout', ctrl.logout);

// ─── Forgot Password / PIN (public) ───
router.post('/forgot-password', validate(forgotPasswordSchema), ctrl.forgotPassword);
router.post('/reset-password', validate(resetPasswordSchema), ctrl.resetPassword);
router.post('/forgot-pin', validate(forgotPinSchema), ctrl.forgotPin);
router.post('/reset-pin', validate(resetPinSchema), ctrl.resetPin);

// ─── Update Profile (logged-in user) ───
router.patch(
  '/profile',
  protect,
  userOnly,
  validate(updateProfileSchema),
  ctrl.updateProfile,
);

// ─── Admin PIN ───
router.post('/admin/set-pin', protect, adminOnly, ctrl.adminSetPin);
router.post('/admin/verify-pin', protect, adminOnly, ctrl.adminVerifyPin);

// ─── User PIN ───
router.post('/user/verify-pin', protect, userOnly, ctrl.verifyUserPin);
router.post('/user/change-pin', protect, userOnly, ctrl.changeUserPin);

// ─── Admin Create ───
router.post('/admin/create', protect, adminOnly, validate(createAdminSchema), ctrl.createAdmin);

export default router;