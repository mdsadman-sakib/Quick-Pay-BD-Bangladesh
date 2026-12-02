
import { Router } from 'express';
import * as ctrl from '../controllers/giftBoxController';

import {
  protect,
  checkAccountStatus,
  userOnly,
  adminOnly,
  requirePermission,
} from '../middlewares/auth';

const r = Router();

// ═══════════════════════════════════
// USER ROUTES
// ═══════════════════════════════════

// GET MY GIFT BOX
r.get(
  '/my',
  protect,
  checkAccountStatus,
  userOnly,
  ctrl.getMyGiftBox,
);

// CLAIM GIFT BOX
r.post(
  '/claim',
  protect,
  checkAccountStatus,
  userOnly,
  ctrl.claimMyGiftBox,
);

// GET MY REWARD POINTS
r.get(
  '/reward-points',
  protect,
  checkAccountStatus,
  userOnly,
  ctrl.getMyRewardPoints,
);

// ═══════════════════════════════════
// ADMIN ROUTES
// ═══════════════════════════════════

// CREATE GIFT BOX
r.post(
  '/gift-boxes',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminCreateGiftBox,
);

// LIST GIFT BOXES
r.get(
  '/gift-boxes',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:read'),
  ctrl.adminListGiftBoxes,
);

// APPROVE GIFT BOX
r.post(
  '/gift-boxes/:id/approve',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminApproveGiftBox,
);

// REJECT GIFT BOX
r.post(
  '/gift-boxes/:id/reject',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminRejectGiftBox,
);

// DELETE SINGLE GIFT BOX
r.delete(
  '/gift-boxes/:id',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminDeleteGiftBox,
);

// DELETE GIFT BOX HISTORY
r.delete(
  '/gift-boxes/history/all',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminDeleteGiftBoxHistory,
);

// ═══════════════════════════════════
// ADMIN REWARD POINTS
// ═══════════════════════════════════

// SET REWARD POINTS
r.post(
  '/reward-points/set',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminSetRewardPoints,
);

// ADJUST REWARD POINTS
r.post(
  '/reward-points/adjust',
  protect,
  checkAccountStatus,
  adminOnly,
  requirePermission('gift:write'),
  ctrl.adminAdjustRewardPoints,
);

export default r;
