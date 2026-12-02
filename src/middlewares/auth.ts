import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { fail } from '../utils/response';
import { AuthPayload } from '../types';
import { PERMISSIONS, AdminRole } from '../config/constants';
import Admin from '../models/Admin';
import User from '../models/User';

// ─────────────────────────────────────────────────────────
// 🔒 protect — JWT verify
// ─────────────────────────────────────────────────────────
export const protect = (req: any, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return fail(res, 'Not authorized', 401);
  try {
    req.user = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthPayload;
    next();
  } catch {
    return fail(res, 'Invalid or expired token', 401);
  }
};

// ─────────────────────────────────────────────────────────
// ✅ checkAccountStatus
// - Token বাতিল করে না (user logged in থাকবে)
// - status BLOCKED/SUSPENDED/PENDING হলে 403 দেয়
// - error message-এ "suspended" / "blocked" শব্দ থাকতেই হবে
//   (frontend এই শব্দ দেখে status detect করে)
// - suspendedUntil পার হলে auto-ACTIVE
// ─────────────────────────────────────────────────────────
export const checkAccountStatus = async (
  req: any, res: Response, next: NextFunction,
) => {
  try {
    const actor = req.user;
    if (!actor) return fail(res, 'Not authorized', 401);

    // ─── ADMIN ───
    if (actor.actorType === 'ADMIN') {
      const admin = await Admin.findById(actor.sub).select(
        'status suspendedUntil blockedReason',
      );
      if (!admin) return fail(res, 'Admin not found', 401);

      if (admin.status === 'BLOCKED') {
        return fail(
          res,
          `Account blocked: ${admin.blockedReason || 'Contact SUPER_ADMIN'}`,
          403,
        );
      }

      if (admin.status === 'INACTIVE') {
        return fail(res, 'Account inactive', 403);
      }

      if (admin.status === 'SUSPENDED') {
        // ✅ suspendedUntil পার হলে auto-ACTIVE
        if (admin.suspendedUntil && admin.suspendedUntil < new Date()) {
          admin.status = 'ACTIVE';
          admin.suspendedUntil = undefined;
          admin.blockedReason = undefined;
          await admin.save();
          return next();
        }
        return fail(
          res,
          `Account suspended: ${admin.blockedReason || 'Contact SUPER_ADMIN'}`,
          403,
        );
      }

      return next();
    }

    // ─── USER ───
    const user = await User.findById(actor.sub).select(
      'status suspendedUntil blockedReason',
    );
    if (!user) return fail(res, 'User not found', 401);

    if (user.status === 'BLOCKED') {
      return fail(
        res,
        `Account blocked: ${user.blockedReason || 'Contact support'}`,
        403,
      );
    }

    if (user.status === 'SUSPENDED') {
      // ✅ suspendedUntil পার হলে auto-ACTIVE
      if (user.suspendedUntil && user.suspendedUntil < new Date()) {
        user.status = 'ACTIVE';
        user.suspendedUntil = undefined;
        user.blockedReason = undefined;
        await user.save();
        return next();
      }
      return fail(
        res,
        `Account suspended: ${user.blockedReason || 'Contact support'}`,
        403,
      );
    }

    if (user.status === 'PENDING') {
      return fail(res, 'Account pending approval', 403);
    }

    return next();
  } catch (e) {
    console.error('❌ [checkAccountStatus] error:', e);
    return fail(res, 'Account status check failed', 500);
  }
};

// ─────────────────────────────────────────────────────────
// 👤 userOnly / 👑 adminOnly
// ─────────────────────────────────────────────────────────
export const userOnly = (req: any, res: Response, next: NextFunction) => {
  if (req.user?.actorType !== 'USER') return fail(res, 'User access only', 403);
  next();
};

export const adminOnly = (req: any, res: Response, next: NextFunction) => {
  if (req.user?.actorType !== 'ADMIN') return fail(res, 'Admin access only', 403);
  next();
};

// ─────────────────────────────────────────────────────────
// ✅ requirePermission (role-based)
// ─────────────────────────────────────────────────────────
export const requirePermission = (perm: string) => {
  return (req: any, res: Response, next: NextFunction) => {
    if (req.user?.actorType !== 'ADMIN') {
      return fail(res, 'Admin access only', 403);
    }
    const role = req.user.role as AdminRole;
    if (!role) return fail(res, 'Role missing in token', 403);

    const perms = PERMISSIONS[role] || [];
    const isSuper = perms.includes('*');
    const hasPerm = isSuper || perms.includes(perm);

    if (!hasPerm) {
      return fail(res, `Permission denied: ${perm}`, 403);
    }
    next();
  };
};

// ─────────────────────────────────────────────────────────
// ✅ protectSuperAdmin
// - SUPER_ADMIN কে কেউ delete/suspend/block/demote করতে পারবে না
// - শুধু নিজে (একই SUPER_ADMIN) নিজের ডেটা বদলাতে পারবে
// ─────────────────────────────────────────────────────────
export const protectSuperAdmin = async (
  req: any, res: Response, next: NextFunction,
) => {
  const targetId = req.params.id || req.body?.adminId;
  const callerRole = req.user?.role;

  if (!targetId) return next();

  try {
    const target = await Admin.findById(targetId).select('role');
    if (!target) return fail(res, 'Admin not found', 404);

    if (target.role === 'SUPER_ADMIN') {
      if (callerRole !== 'SUPER_ADMIN') {
        return fail(res, 'Cannot modify SUPER_ADMIN', 403);
      }
      if (req.user.sub !== String(target._id)) {
        return fail(res, 'Cannot modify another SUPER_ADMIN', 403);
      }
    }
    next();
  } catch {
    return fail(res, 'Authorization failed', 500);
  }
};