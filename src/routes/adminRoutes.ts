// 📁 src/routes/adminRoutes.ts
import { Router } from 'express';
import * as ctrl from '../controllers/adminController';
import * as addMoneyCtrl from '../controllers/addMoneyController';
import * as supportCtrl from '../controllers/supportController';
import * as bankingCtrl from '../controllers/bankingController';
import * as packCtrl from '../controllers/rechargePackageController';
import {
  protect, adminOnly, requirePermission, checkAccountStatus, protectSuperAdmin,
} from '../middlewares/auth';

const router = Router();

router.use(protect, adminOnly, checkAccountStatus);

// ─── DASHBOARD ───
router.get('/dashboard', ctrl.dashboard);

// ─── SUPPORT SETTINGS ───
router.get('/support/settings', supportCtrl.getSupportSettings);
router.put('/support/settings', supportCtrl.updateSupportSettings);

// ─── ADD MONEY ───
router.get('/add-money', addMoneyCtrl.listForAdmin);
router.post('/add-money/:id/approve', addMoneyCtrl.approve);
router.post('/add-money/:id/reject', addMoneyCtrl.reject);

// ─── USERS ───
router.get('/users', ctrl.listUsers);
router.get('/users/:id/details', ctrl.getUserDetails);
router.put('/users/:id/status', ctrl.updateUserStatus);
router.delete('/users/:id', ctrl.deleteUser);

router.post('/users/:id/make-admin', ctrl.makeAdmin);
router.post('/admins/:id/demote', ctrl.demoteAdmin);

// ─── ADMIN MANAGEMENT ───
router.get('/admins', ctrl.listAdmins);
router.post('/admins', ctrl.createAdmin);
router.put('/admins/:id/status', protectSuperAdmin, ctrl.updateAdminStatus);
router.delete('/admins/:id', protectSuperAdmin, ctrl.deleteAdmin);

// ─── TRANSACTIONS ───
router.get('/transactions', ctrl.listTransactions);
router.get('/transactions/pending', ctrl.listPendingTransactions);
router.post('/transactions/:id/approve', ctrl.approveTransaction);
router.post('/transactions/:id/reject', ctrl.rejectTransaction);
router.delete('/transactions/:id', ctrl.deleteTransaction);

// ─── WALLETS ───
router.get('/wallets/:userId', ctrl.getWallet);
router.post('/wallets/adjust', ctrl.adjustWallet);
router.get('/wallets/:userId/ledger', ctrl.walletLedger);
router.post('/wallets/:userId/freeze', ctrl.freeze);
router.post('/wallets/:userId/unfreeze', ctrl.unfreeze);

// ─── LIMITS & COMMISSIONS ───
router.get('/limits', ctrl.listLimits);
router.post('/limits', ctrl.upsertLimit);
router.get('/commissions', ctrl.listCommissions);
router.post('/commissions', ctrl.upsertCommission);
router.delete('/commissions/:id', ctrl.deleteCommission);

// ─── RECHARGE PACKAGES ───
router.get('/recharge-packages', packCtrl.adminListPackages);
router.post('/recharge-packages', packCtrl.createPackage);
router.put('/recharge-packages/:id', packCtrl.updatePackage);
router.delete('/recharge-packages/:id', packCtrl.deletePackage);

// ─── BANKING ───
router.get(
  '/banking',
  requirePermission('banking:read'),
  bankingCtrl.getAllForAdmin,
);

// ═════════════════════════════════════════════════════════════
// ✅ GIFT BOX (নতুন)
// ═════════════════════════════════════════════════════════════
router.post('/gift-boxes', requirePermission('users:write'), ctrl.createGiftBox);
router.get('/gift-boxes', requirePermission('users:read'), ctrl.listGiftBoxes);
router.delete('/gift-boxes/:id', requirePermission('users:write'), ctrl.deleteGiftBox);

router.post('/reward-points/set', requirePermission('users:write'), ctrl.setRewardPoints);
router.post('/reward-points/adjust', requirePermission('users:write'), ctrl.adjustRewardPoints);

export default router;