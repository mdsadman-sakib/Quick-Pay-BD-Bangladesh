// 📁 src/controllers/adminController.ts
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import User from '../models/User';
import Admin from '../models/Admin';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import AddMoneyRequest from '../models/AddMoneyRequest';
import TransactionLimit from '../models/TransactionLimit';
import Commission from '../models/Commission';
import Notification from '../models/Notification'; // ✅ NEW
import { AppError } from '../utils/AppError';
import { paginate } from '../utils/pagination';
import * as adminWallet from '../services/adminWalletService';
import { postLedger } from '../services/ledgerService';
import { ADMIN_ROLES, PERMISSIONS, AdminRole } from '../config/constants';

// ✅ gift box service
import * as giftBoxService from '../services/giftBoxService';
import { GiftBox } from '../models/GiftBox';

// ✅ notification service
import { notify, notifyAdmin } from '../services/notificationService';

// ═══════════════════════════════════════════════════════════════
// TYPE CONSTANTS
// ═══════════════════════════════════════════════════════════════
const INSTANT_DEBIT_TYPES = [
  'SEND_MONEY',
  'CASHOUT',
  'MOBILE_BANKING',
  'RECHARGE',
  'PAY_BILL',
  'BANKING',
  'DRIVE_PACK',
  'ECOMMERCE',
  'AKASH_BILL',
];

// ─────────────────────────────────────────────────────────────
// HELPER: Notification type → Activity type
// ─────────────────────────────────────────────────────────────
function mapNotifTypeToActivity(notifType: string): string {
  const map: Record<string, string> = {
    NEW_USER: 'USER_REGISTERED',
    NEW_ADMIN: 'ADMIN_CREATED',
    ADD_MONEY_REQUEST: 'TRANSACTION_CREATED',
    SEND_MONEY_REQUEST: 'TRANSACTION_CREATED',
    WITHDRAW_REQUEST: 'TRANSACTION_CREATED',
    GIFT_BOX_CLAIM: 'TRANSACTION_CREATED',
    TRANSACTION_APPROVED: 'TRANSACTION_APPROVED',
    TRANSACTION_REJECTED: 'TRANSACTION_REJECTED',
    SUPPORT_TICKET: 'SUPPORT_TICKET',
    SECURITY: 'SECURITY',
  };
  return map[notifType] || 'ACTIVITY';
}

// ─────────────────────────────────────────────────────────────
// 1. DASHBOARD
// ─────────────────────────────────────────────────────────────
export const dashboard = asyncHandler(async (_req: Request, res: Response) => {
  const [
    totalUsers,
    activeUsers,
    blockedUsers,
    pendingAddMoney,
    totalTransactions,
    todayTx,
    totalAdmins,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ status: 'ACTIVE' }),
    User.countDocuments({ status: 'BLOCKED' }),
    AddMoneyRequest.countDocuments({ status: 'PENDING' }),
    Transaction.countDocuments(),
    (async () => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return Transaction.countDocuments({ createdAt: { $gte: d } });
    })(),
    Admin.countDocuments(),
  ]);

  const totalBalance =
    (await Wallet.aggregate([
      { $group: { _id: null, sum: { $sum: '$availableBalance' } } },
    ]))[0]?.sum || 0;

  // ═══════════════════════════════════════════
  // ✅ 1. Recent users
  // ═══════════════════════════════════════════
  const recentUsers = await User.find()
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  // ✅ 2. Recent transactions
  const recentTxns = await Transaction.find()
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('senderId', 'fullName')
    .lean();

  // ✅ 3. Recent admin notifications
  const recentAdminNotifs = await Notification.find({
    recipientType: 'ADMIN',
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  // ═══════════════════════════════════════════
  // ✅ Merge সব একসাথে
  // ═══════════════════════════════════════════
  const activities = [
    // Users
    ...recentUsers.map((u: any) => ({
      id: u._id,
      type: 'USER_REGISTERED',
      title: '👤 New User Registered',
      message: `${u.fullName} (${u.phone}) created an account.`,
      amount: undefined,
      date: u.createdAt,
    })),

    // Transactions
    ...recentTxns.map((t: any) => ({
      id: t._id,
      type:
        t.status === 'COMPLETED'
          ? 'TRANSACTION_APPROVED'
          : t.status === 'REJECTED'
            ? 'TRANSACTION_REJECTED'
            : 'TRANSACTION_CREATED',
      title:
        t.status === 'COMPLETED'
          ? '✅ Transaction Completed'
          : t.status === 'REJECTED'
            ? '❌ Transaction Rejected'
            : `📥 New ${t.type.replace(/_/g, ' ')} Request`,
      message: `${t.senderId?.fullName || 'User'} — ৳${(t.amount / 100).toLocaleString('en-BD')}`,
      amount: t.amount,
      date: t.createdAt,
    })),

    // Admin notifications
    ...recentAdminNotifs.map((n: any) => ({
      id: n._id,
      type: mapNotifTypeToActivity(n.type),
      title: n.title,
      message: n.body,
      amount: n.meta?.amount,
      date: n.createdAt,
    })),
  ]
    // ✅ Duplicate remove
    .filter((v, i, arr) => arr.findIndex((x) => x.id === v.id) === i)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 30);

  return ok(res, {
    totalUsers,
    activeUsers,
    blockedUsers,
    totalAdmins,
    totalBalance,
    pendingAddMoney,
    totalTransactions,
    todayTransactions: todayTx,
    recentActivities: activities,
  });
});

// ─────────────────────────────────────────────────────────────
// 2. USERS
// ─────────────────────────────────────────────────────────────
export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const { q, status } = req.query as any;
  const { page, limit, skip } = paginate(req.query);

  const filter: any = {};
  if (status) filter.status = status;
  if (q)
    filter.$or = [
      { fullName: new RegExp(q, 'i') },
      { phone: new RegExp(q, 'i') },
      { userId: new RegExp(q, 'i') },
    ];

  const [users, total] = await Promise.all([
    User.find(filter).skip(skip).limit(limit).sort({ createdAt: -1 }),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((u) => u._id);
  const phones = users.map((u) => u.phone);

  const [wallets, admins] = await Promise.all([
    Wallet.find({ userId: { $in: userIds } }),
    Admin.find({ phone: { $in: phones } }).select('phone role status'),
  ]);

  const walletMap = new Map(wallets.map((w) => [w.userId.toString(), w]));
  const adminMap = new Map(admins.map((a) => [a.phone, { role: a.role, status: a.status }]));

  const rows = users.map((u: any) => ({
    ...u.toObject(),
    wallet: walletMap.get(u._id.toString()) || null,
    isAdmin: adminMap.has(u.phone),
    adminRole: adminMap.get(u.phone)?.role || null,
    adminStatus: adminMap.get(u.phone)?.status || null,
    isPromotedToAdmin: !!u.isPromotedToAdmin,
  }));

  return ok(res, { rows, total, page, limit });
});

export const getUserDetails = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.params.id;

  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', 404);

  const wallet = await Wallet.findOne({ userId });
  const adminRecord = await Admin.findOne({ phone: user.phone }).select(
    '_id role status blockedReason suspendedUntil',
  );

  const transactions = await Transaction.find({
    $or: [{ senderId: userId }, { receiverId: userId }],
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('senderId', 'fullName phone')
    .populate('receiverId', 'fullName phone');

  return ok(res, {
    user,
    wallet,
    transactions,
    isAdmin: !!adminRecord,
    adminInfo: adminRecord
      ? {
        adminId: adminRecord._id,
        role: adminRecord.role,
        status: adminRecord.status,
        blockedReason: adminRecord.blockedReason,
        suspendedUntil: adminRecord.suspendedUntil,
      }
      : null,
    promotedSnapshot: (user as any).previousUserSnapshot || null,
  });
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status, reason, suspendedUntil } = req.body;

  if (!['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLOCKED', 'PENDING'].includes(status)) {
    throw new AppError('Invalid status', 400);
  }

  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);

  user.status = status;
  user.blockedReason = status === 'BLOCKED' ? (reason || 'Blocked by admin') : undefined;
  user.suspendedUntil =
    status === 'SUSPENDED' && suspendedUntil ? new Date(suspendedUntil) : undefined;
  await user.save();

  // ✅ User notification
  try {
    if (status === 'BLOCKED') {
      await notify(
        String(user._id),
        '🚫 Account Blocked',
        `আপনার account block করা হয়েছে। কারণ: ${reason || 'Contact support'}`,
        'ACCOUNT_UPDATE',
        { status, reason },
      );
    } else if (status === 'SUSPENDED') {
      await notify(
        String(user._id),
        '⏸️ Account Suspended',
        `আপনার account suspend করা হয়েছে। কারণ: ${reason || 'Contact support'}`,
        'ACCOUNT_UPDATE',
        { status, reason, suspendedUntil },
      );
    } else if (status === 'ACTIVE') {
      await notify(
        String(user._id),
        '✅ Account Active',
        'আপনার account আবার active করা হয়েছে।',
        'ACCOUNT_UPDATE',
        { status },
      );
    }

    // ✅ Admin notification
    await notifyAdmin(
      status === 'BLOCKED'
        ? '🚫 User Blocked'
        : status === 'SUSPENDED'
          ? '⏸️ User Suspended'
          : '✅ User Activated',
      `${user.fullName} (${user.phone}) — ${reason || 'status changed'}`,
      'SECURITY',
      { userId: String(user._id), status },
    );
  } catch (e: any) {
    console.error('[notify] user status push failed:', e.message);
  }

  return ok(res, user, `User status changed to ${status}`);
});

export const deleteUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.params.id;

  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', 404);

  await Promise.all([
    Wallet.deleteMany({ userId }),
    Transaction.deleteMany({
      $or: [{ senderId: userId }, { receiverId: userId }],
    }),
    AddMoneyRequest.deleteMany({ userId }),
    Commission.deleteMany({ userSpecific: userId }),
    TransactionLimit.deleteMany({ userId }),
    GiftBox.deleteMany({ userId }),
  ]);

  await User.findByIdAndDelete(userId);

  return ok(
    res,
    { deletedUserId: userId },
    'User and all related data deleted successfully',
  );
});

export const makeAdmin = asyncHandler(async (req: any, res: Response) => {
  const { id } = req.params;
  const { role = 'MANAGER', password } = req.body as {
    role?: typeof ADMIN_ROLES[number];
    password?: string;
  };
  const caller = req.user;

  const callerPerms = PERMISSIONS[caller.role as AdminRole] || [];
  if (caller.role !== 'SUPER_ADMIN' && !callerPerms.includes('admins:write')) {
    throw new AppError('Insufficient permission', 403);
  }

  if (!ADMIN_ROLES.includes(role)) {
    throw new AppError(`Invalid role. Allowed: ${ADMIN_ROLES.join(', ')}`, 400);
  }

  if (role === 'SUPER_ADMIN' && caller.role !== 'SUPER_ADMIN') {
    throw new AppError('Only SUPER_ADMIN can create another SUPER_ADMIN', 403);
  }

  const user = await User.findById(id).select('+passwordHash +transactionPinHash');
  if (!user) throw new AppError('User not found', 404);

  if (user.status !== 'ACTIVE') {
    throw new AppError('Only active users can be promoted', 400);
  }

  const existing = await Admin.findOne({ phone: user.phone });
  if (existing) throw new AppError('This user is already an admin', 409);

  const passwordHash = password
    ? await bcrypt.hash(password, 12)
    : (user as any).passwordHash;

  const userPinHash = (user as any).transactionPinHash;

  const adminData: any = {
    fullName: user.fullName,
    phone: user.phone,
    passwordHash,
    role,
    division: (user as any).division,
    status: 'ACTIVE',
    createdBy: caller.sub,
  };

  if (userPinHash) {
    adminData.adminPinHash = userPinHash;
    adminData.pinSet = true;
  } else {
    adminData.pinSet = false;
  }

  const admin = await Admin.create(adminData);

  user.status = 'SUSPENDED';
  (user as any).isPromotedToAdmin = true;
  (user as any).promotedAdminId = admin._id;
  (user as any).previousUserSnapshot = {
    fullName: user.fullName,
    phone: user.phone,
    division: (user as any).division,
    originalStatus: 'ACTIVE',
    promotedAt: new Date(),
    promotedBy: caller.sub,
    promotedRole: role,
    adminId: admin._id,
  };
  await user.save();

  try {
    await notifyAdmin(
      '👑 নতুন Admin তৈরি হয়েছে',
      `${user.fullName} (${user.phone}) — Role: ${role}`,
      'NEW_ADMIN',
      { adminId: String(admin._id), role },
    );
  } catch (e: any) {
    console.error('[notify] make-admin push failed:', e.message);
  }

  return ok(
    res,
    {
      admin: {
        _id: admin._id,
        fullName: admin.fullName,
        phone: admin.phone,
        role: admin.role,
        status: admin.status,
      },
      userPromoted: true,
      message: `User promoted to ${role}`,
    },
    'User promoted to admin',
    201,
  );
});

export const demoteAdmin = asyncHandler(async (req: any, res: Response) => {
  const { id } = req.params;
  const caller = req.user;

  const callerPerms = PERMISSIONS[caller.role as AdminRole] || [];
  if (caller.role !== 'SUPER_ADMIN' && !callerPerms.includes('admins:write')) {
    throw new AppError('Insufficient permission', 403);
  }

  const admin = await Admin.findById(id);
  if (!admin) throw new AppError('Admin not found', 404);

  if (admin.role === 'SUPER_ADMIN') {
    if (caller.role !== 'SUPER_ADMIN') {
      throw new AppError('Cannot demote SUPER_ADMIN', 403);
    }
    if (caller.sub !== String(admin._id)) {
      throw new AppError('Cannot demote another SUPER_ADMIN', 403);
    }
  }

  const linkedUser = await User.findOne({ promotedAdminId: admin._id });

  if (linkedUser) {
    const snap: any = linkedUser.previousUserSnapshot;
    linkedUser.status = snap?.originalStatus || 'ACTIVE';
    (linkedUser as any).isPromotedToAdmin = false;
    (linkedUser as any).promotedAdminId = null;
    (linkedUser as any).previousUserSnapshot = null;
    await linkedUser.save();
  }

  await Admin.deleteOne({ _id: admin._id });

  return ok(
    res,
    {
      demoted: true,
      userId: linkedUser?._id || null,
      message: linkedUser
        ? 'Admin demoted back to user'
        : 'Admin deleted (no linked user found)',
    },
    'Admin demoted successfully',
  );
});

export const updateAdminStatus = asyncHandler(async (req: any, res: Response) => {
  const { id } = req.params;
  const { status, reason, suspendedUntil } = req.body;
  const caller = req.user;

  if (!['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLOCKED'].includes(status)) {
    throw new AppError('Invalid status', 400);
  }

  const admin = await Admin.findById(id);
  if (!admin) throw new AppError('Admin not found', 404);

  if (admin.role === 'SUPER_ADMIN') {
    if (caller.role !== 'SUPER_ADMIN') {
      throw new AppError('Cannot modify SUPER_ADMIN status', 403);
    }
    if (status !== 'ACTIVE') {
      throw new AppError('SUPER_ADMIN cannot be suspended or blocked', 403);
    }
  }

  const callerPerms = PERMISSIONS[caller.role as AdminRole] || [];
  if (caller.role !== 'SUPER_ADMIN' && !callerPerms.includes('admins:write')) {
    throw new AppError('Insufficient permission', 403);
  }

  admin.status = status;
  admin.blockedReason = status === 'BLOCKED' ? (reason || 'Blocked by admin') : undefined;
  admin.suspendedUntil =
    status === 'SUSPENDED' && suspendedUntil ? new Date(suspendedUntil) : undefined;
  await admin.save();

  return ok(res, admin, `Admin status changed to ${status}`);
});

// ─────────────────────────────────────────────────────────────
// 3. ADMIN MANAGEMENT
// ─────────────────────────────────────────────────────────────
export const listAdmins = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await Admin.find()
    .select('-passwordHash -adminPinHash')
    .sort({ createdAt: -1 });

  const adminIds = rows.map((a) => a._id);
  const linkedUsers = await User.find({ promotedAdminId: { $in: adminIds } }).select(
    '_id promotedAdminId',
  );
  const linkMap = new Map(linkedUsers.map((u: any) => [String(u.promotedAdminId), u._id]));

  const result = rows.map((a: any) => ({
    ...a.toObject(),
    linkedUserId: linkMap.get(String(a._id)) || null,
    isPromoted: !!linkMap.get(String(a._id)),
  }));

  return ok(res, result);
});

export const createAdmin = asyncHandler(async (req: any, res: Response) => {
  const { fullName, phone, password, role = 'MANAGER', division } = req.body;
  const caller = req.user;

  const callerPerms = PERMISSIONS[caller.role as AdminRole] || [];
  if (caller.role !== 'SUPER_ADMIN' && !callerPerms.includes('admins:write')) {
    throw new AppError('Insufficient permission', 403);
  }

  if (!ADMIN_ROLES.includes(role)) {
    throw new AppError(`Invalid role. Allowed: ${ADMIN_ROLES.join(', ')}`, 400);
  }
  if (role === 'SUPER_ADMIN' && caller.role !== 'SUPER_ADMIN') {
    throw new AppError('Only SUPER_ADMIN can create SUPER_ADMIN', 403);
  }

  const [adminExists, userExists] = await Promise.all([
    Admin.findOne({ phone }),
    User.findOne({ phone }),
  ]);
  if (adminExists) throw new AppError('Admin phone already exists', 409);
  if (userExists) throw new AppError('Phone already registered as user', 409);

  const admin = await Admin.create({
    fullName,
    phone,
    passwordHash: await bcrypt.hash(password, 12),
    role,
    division,
    status: 'ACTIVE',
    pinSet: false,
    createdBy: caller.sub,
  });

  try {
    await notifyAdmin(
      '👑 নতুন Admin তৈরি হয়েছে',
      `${admin.fullName} (${admin.phone}) — Role: ${admin.role}`,
      'NEW_ADMIN',
      { adminId: String(admin._id), role: admin.role },
    );
  } catch (e: any) {
    console.error('[notify] create-admin push failed:', e.message);
  }

  return ok(res, admin, 'Admin created successfully');
});

export const deleteAdmin = asyncHandler(async (req: any, res: Response) => {
  const admin = await Admin.findById(req.params.id);
  if (!admin) throw new AppError('Admin not found', 404);

  if (admin.role === 'SUPER_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
    throw new AppError('Cannot delete SUPER_ADMIN', 403);
  }

  await Admin.findByIdAndDelete(req.params.id);
  return ok(res, null, 'Admin deleted successfully');
});

// ─────────────────────────────────────────────────────────────
// 4. TRANSACTIONS
// ─────────────────────────────────────────────────────────────
export const listTransactions = asyncHandler(async (req: Request, res: Response) => {
  const { type, status } = req.query as any;
  const { page, limit, skip } = paginate(req.query);

  const filter: any = {};
  if (type) filter.type = type;
  if (status) filter.status = status;

  const [transactions, total] = await Promise.all([
    Transaction.find(filter)
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 })
      .populate('senderId', 'fullName phone userId location')
      .populate('receiverId', 'fullName phone userId'),
    Transaction.countDocuments(filter),
  ]);

  const senderIds = transactions.map((t) => t.senderId?._id).filter(Boolean);
  const wallets = await Wallet.find({ userId: { $in: senderIds } });
  const walletMap = new Map(wallets.map((w) => [w.userId.toString(), w.availableBalance]));

  const rows = transactions.map((t) => {
    const sender = t.senderId as any;
    const balance = sender ? walletMap.get(sender._id.toString()) || 0 : 0;

    return {
      ...t.toObject(),
      senderBalance: balance,
    };
  });

  return ok(res, { rows, total, page, limit });
});

export const listPendingTransactions = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await Transaction.find({ status: 'PENDING' })
    .sort({ createdAt: -1 })
    .populate('senderId', 'fullName phone userId')
    .populate('receiverId', 'fullName phone userId');

  return ok(res, rows);
});

export const approveTransaction = asyncHandler(async (req: any, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const txn = await Transaction.findById(req.params.id).session(session);
    if (!txn) throw new AppError('Transaction not found', 404);
    if (txn.status !== 'PENDING') {
      throw new AppError('Transaction is not pending', 400);
    }

    let finalAmount = txn.amount;
    if (req.body.approvedAmount !== undefined && req.body.approvedAmount !== null) {
      const parsed = Math.round(Number(req.body.approvedAmount) * 100);
      if (!isNaN(parsed) && parsed > 0) finalAmount = parsed;
    }

    if (txn.type === 'SEND_MONEY') {
      let receiverId: any = txn.receiverId;

      if (!receiverId) {
        const receiverPhone = txn.metadata?.receiverPhone || txn.metadata?.receiver;
        if (receiverPhone) {
          const receiver = await User.findOne({ phone: receiverPhone }).session(session);
          if (receiver) receiverId = receiver._id;
        }
      }

      if (!receiverId) {
        throw new AppError(
          'Receiver not found. Cannot approve. Reject to refund sender.',
          400,
        );
      }

      const receiverWallet = await Wallet.findOne({ userId: receiverId }).session(session);
      if (!receiverWallet) throw new AppError('Receiver wallet not found', 404);
      if (receiverWallet.status === 'FROZEN') {
        throw new AppError('Receiver wallet is frozen', 403);
      }

      await postLedger(session, {
        walletId: receiverWallet._id as any,
        userId: receiverId as any,
        transactionRef: txn.transactionId,
        direction: 'CREDIT',
        amount: finalAmount,
        reference: `AdminApproved:${txn._id}`,
        metadata: {
          adminId: req.user.sub,
          senderId: txn.senderId,
          provider: txn.metadata?.provider,
        },
      });

      if (finalAmount < txn.amount) {
        const senderWallet = await Wallet.findOne({
          userId: txn.senderId,
        }).session(session);
        if (senderWallet) {
          await postLedger(session, {
            walletId: senderWallet._id as any,
            userId: txn.senderId as any,
            transactionRef: txn.transactionId,
            direction: 'CREDIT',
            amount: txn.amount - finalAmount,
            reference: `AmountAdjustRefund:${txn._id}`,
            metadata: {
              adminId: req.user.sub,
              reason: 'Approved amount less than requested',
            },
          });
        }
      }

      txn.receiverId = receiverId;
      txn.amount = finalAmount;
      txn.status = 'COMPLETED';
      txn.metadata = {
        ...txn.metadata,
        approvedAt: new Date(),
        approvedBy: req.user.sub,
      };
      await txn.save({ session });

      await session.commitTransaction();

      try {
        if (txn.senderId) {
          await notify(
            String(txn.senderId),
            '✅ Send Money Approved',
            `৳${(finalAmount / 100).toLocaleString('en-BD')} সফলভাবে পাঠানো হয়েছে।`,
            'TRANSACTION_APPROVED',
            { transactionId: txn.transactionId, amount: finalAmount },
          );
        }

        if (receiverId) {
          await notify(
            String(receiverId),
            '💰 টাকা পেয়েছেন',
            `৳${(finalAmount / 100).toLocaleString('en-BD')} আপনার account এ এসেছে।`,
            'TRANSACTION',
            { transactionId: txn.transactionId, amount: finalAmount },
          );
        }

        await notifyAdmin(
          '✅ Transaction Approved',
          `৳${(finalAmount / 100).toLocaleString('en-BD')} — SEND_MONEY`,
          'TRANSACTION_APPROVED',
          { transactionId: txn.transactionId },
        );
      } catch (e: any) {
        console.error('[notify] approve push failed:', e.message);
      }

      return ok(
        res,
        { _id: txn._id, status: txn.status },
        'Send money approved — receiver credited',
      );
    }

    if (txn.type === 'ADD_MONEY') {
      const senderWallet = await Wallet.findOne({
        userId: txn.senderId,
      }).session(session);
      if (!senderWallet) throw new AppError('Sender Wallet not found', 404);

      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: txn.senderId as any,
        transactionRef: txn.transactionId,
        direction: 'CREDIT',
        amount: finalAmount,
        reference: `AdminApproved:${txn._id}`,
        metadata: { adminId: req.user.sub },
      });

      txn.amount = finalAmount;
      txn.status = 'COMPLETED';
      txn.metadata = {
        ...txn.metadata,
        approvedAt: new Date(),
        approvedBy: req.user.sub,
      };
      await txn.save({ session });

      await session.commitTransaction();

      try {
        if (txn.senderId) {
          await notify(
            String(txn.senderId),
            '💰 Money Added',
            `৳${(finalAmount / 100).toLocaleString('en-BD')} আপনার wallet এ যোগ হয়েছে।`,
            'ADD_MONEY_APPROVED',
            { transactionId: txn.transactionId, amount: finalAmount },
          );
        }

        await notifyAdmin(
          '✅ Add Money Approved',
          `৳${(finalAmount / 100).toLocaleString('en-BD')}`,
          'TRANSACTION_APPROVED',
          { transactionId: txn.transactionId },
        );
      } catch (e: any) {
        console.error('[notify] approve push failed:', e.message);
      }

      return ok(
        res,
        { _id: txn._id, status: txn.status },
        'Add money approved — user credited',
      );
    }

    const senderWallet = await Wallet.findOne({
      userId: txn.senderId,
    }).session(session);
    if (!senderWallet) throw new AppError('Sender Wallet not found', 404);

    if (finalAmount < txn.amount) {
      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: txn.senderId as any,
        transactionRef: txn.transactionId,
        direction: 'CREDIT',
        amount: txn.amount - finalAmount,
        reference: `AmountAdjustRefund:${txn._id}`,
        metadata: {
          adminId: req.user.sub,
          reason: 'Approved amount less than requested',
        },
      });
    }

    txn.amount = finalAmount;
    txn.status = 'COMPLETED';
    txn.metadata = {
      ...txn.metadata,
      approvedAt: new Date(),
      approvedBy: req.user.sub,
    };
    await txn.save({ session });

    await session.commitTransaction();

    try {
      if (txn.senderId) {
        await notify(
          String(txn.senderId),
          '✅ Transaction Approved',
          `৳${(finalAmount / 100).toLocaleString('en-BD')} — ${txn.type.replace(/_/g, ' ')} সফল হয়েছে।`,
          'TRANSACTION_APPROVED',
          { transactionId: txn.transactionId, amount: finalAmount },
        );
      }
      await notifyAdmin(
        '✅ Transaction Approved',
        `৳${(finalAmount / 100).toLocaleString('en-BD')} — ${txn.type}`,
        'TRANSACTION_APPROVED',
        { transactionId: txn.transactionId },
      );
    } catch (e: any) {
      console.error('[notify] approve push failed:', e.message);
    }

    return ok(res, { _id: txn._id, status: txn.status }, 'Transaction approved');
  } catch (e: any) {
    await session.abortTransaction();
    console.error('❌ Approve Error:', e);
    throw e;
  } finally {
    session.endSession();
  }
});

export const rejectTransaction = asyncHandler(async (req: any, res: Response) => {
  const txnCheck = await Transaction.findById(req.params.id);
  if (!txnCheck) throw new AppError('Transaction not found', 404);

  const adminId = req.user?.sub;
  const reason = req.body.reason || 'Verification failed';

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const txn = await Transaction.findById(req.params.id).session(session);
    if (!txn) throw new AppError('Transaction not found', 404);

    if (txn.type === 'SEND_MONEY' && txn.status === 'COMPLETED') {
      const senderWallet = await Wallet.findOne({
        userId: txn.senderId,
      }).session(session);
      if (!senderWallet) throw new AppError('Sender wallet not found', 404);

      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: txn.senderId as any,
        transactionRef: txn.transactionId,
        direction: 'CREDIT',
        amount: txn.amount,
        reference: `Reversal:${txn.transactionId}`,
        metadata: { adminId, reason, reversal: true },
      });

      if (txn.receiverId) {
        const receiverWallet = await Wallet.findOne({
          userId: txn.receiverId,
        }).session(session);
        if (receiverWallet) {
          if (receiverWallet.availableBalance < txn.amount) {
            throw new AppError(
              'Receiver has insufficient balance for reversal',
              400,
            );
          }
          await postLedger(session, {
            walletId: receiverWallet._id as any,
            userId: txn.receiverId as any,
            transactionRef: txn.transactionId,
            direction: 'DEBIT',
            amount: txn.amount,
            reference: `Reversal:${txn.transactionId}`,
            metadata: { adminId, reason, reversal: true },
          });
        }
      }

      txn.status = 'REVERSED';
      txn.metadata = {
        ...txn.metadata,
        rejectionReason: reason,
        reversedAt: new Date(),
        reversedBy: adminId,
      };
      await txn.save({ session });

      await session.commitTransaction();

      try {
        const formattedAmount = (txn.amount / 100).toLocaleString('en-BD');

        if (txn.senderId) {
          await notify(
            String(txn.senderId),
            '↩️ Transaction Reversed',
            `আপনার ৳${formattedAmount} লেনদেনটি বাতিল করা হয়েছে। সম্পূর্ণ অর্থ আপনার wallet-এ ফেরত দেওয়া হয়েছে।`,
            'TRANSACTION_REJECTED',
            { transactionId: txn.transactionId, reason: 'Reversed' },
          );
        }

        if (txn.receiverId) {
          await notify(
            String(txn.receiverId),
            '↩️ Transaction Reversed',
            `একটি লেনদেন বাতিল করা হয়েছে। সংশ্লিষ্ট ৳${formattedAmount} আপনার wallet থেকে সমন্বয় করা হয়েছে।`,
            'TRANSACTION_REJECTED',
            { transactionId: txn.transactionId, reason: 'Reversed' },
          );
        }

        await notifyAdmin(
          '↩️ Transaction Reversed',
          `৳${formattedAmount} — ${reason}`,
          'TRANSACTION_REJECTED',
          { transactionId: txn.transactionId },
        );
      } catch (e: any) {
        console.error('[notify] reject push failed:', e.message);
      }

      return ok(
        res,
        { _id: txn._id, status: txn.status },
        'Transaction reversed',
      );
    }

    if (txn.status !== 'PENDING') {
      throw new AppError('Transaction cannot be rejected', 400);
    }

    if (INSTANT_DEBIT_TYPES.includes(txn.type)) {
      const senderWallet = await Wallet.findOne({
        userId: txn.senderId,
      }).session(session);
      if (!senderWallet) throw new AppError('Sender wallet not found', 404);

      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: txn.senderId as any,
        transactionRef: txn.transactionId,
        direction: 'CREDIT',
        amount: txn.amount,
        reference: `Refund:${txn.transactionId}`,
        metadata: {
          adminId,
          reason,
          refundType: `${txn.type}_REJECT`,
          provider: txn.metadata?.provider,
        },
      });
    }

    txn.status = 'REJECTED';
    txn.metadata = {
      ...txn.metadata,
      rejectionReason: reason,
      refundedAt: new Date(),
      rejectedBy: adminId,
    };
    await txn.save({ session });

    await session.commitTransaction();

    try {
      const formattedAmount = (txn.amount / 100).toLocaleString('en-BD');
      const serviceName = txn.type.replace(/_/g, ' ').toLowerCase();

      if (txn.senderId) {
        await notify(
          String(txn.senderId),
          '❌ Transaction Unsuccessful',
          `আপনার ৳${formattedAmount} (${serviceName}) লেনদেনটি সম্পন্ন করা সম্ভব হয়নি। সম্পূর্ণ অর্থ আপনার wallet-এ ফেরত দেওয়া হয়েছে। বিস্তারিত জানতে support-এ যোগাযোগ করুন।`,
          'TRANSACTION_REJECTED',
          {
            transactionId: txn.transactionId,
            reason: 'Could not be processed',
          },
        );
      }

      await notifyAdmin(
        '❌ Transaction Rejected',
        `৳${formattedAmount} — ${reason}`,
        'TRANSACTION_REJECTED',
        { transactionId: txn.transactionId },
      );
    } catch (e: any) {
      console.error('[notify] reject push failed:', e.message);
    }

    return ok(
      res,
      { _id: txn._id, status: txn.status },
      'Transaction rejected and refunded',
    );
  } catch (e: any) {
    await session.abortTransaction();
    console.error('❌ Reject Error:', e);
    throw e;
  } finally {
    session.endSession();
  }
});

export const deleteTransaction = asyncHandler(async (req: any, res: Response) => {
  const { id } = req.params;
  const txn = await Transaction.findByIdAndDelete(id);
  if (!txn) throw new AppError('Transaction not found', 404);
  return ok(res, { deletedId: id }, 'Transaction deleted');
});

// ─────────────────────────────────────────────────────────────
// 5. WALLETS
// ─────────────────────────────────────────────────────────────
export const getWallet = asyncHandler(async (req: Request, res: Response) => {
  const wallet = await Wallet.findOne({ userId: req.params.userId });
  if (!wallet) throw new AppError('Wallet not found', 404);
  return ok(res, wallet);
});

export const adjustWallet = asyncHandler(async (req: any, res: Response) => {
  const { userId, direction, amount, reason, transactionRef } = req.body;
  const result = await adminWallet.adjustWallet({
    adminId: req.user.sub,
    userId,
    direction,
    amount,
    reason,
    transactionRef,
  });

  // ✅ Admin notification
  try {
    await notifyAdmin(
      direction === 'CREDIT' ? '💰 Wallet Credited' : '💸 Wallet Debited',
      `৳${(amount / 100).toLocaleString('en-BD')} ${direction === 'CREDIT' ? 'added to' : 'removed from'} user wallet — ${reason || 'adjustment'}`,
      'WALLET_ADJUST',
      { userId, amount, direction },
    );
  } catch (e: any) {
    console.error('[notify] wallet adjust push failed:', e.message);
  }

  return ok(res, result, 'Wallet adjusted');
});

export const walletLedger = asyncHandler(async (req: Request, res: Response) => {
  const rows = await adminWallet.walletLedger(req.params.userId);
  return ok(res, rows);
});

export const freeze = asyncHandler(async (req: Request, res: Response) => {
  const w = await adminWallet.freezeWallet(req.params.userId);
  if (!w) throw new AppError('Wallet not found', 404);
  return ok(res, w, 'Wallet frozen');
});

export const unfreeze = asyncHandler(async (req: Request, res: Response) => {
  const w = await adminWallet.unfreezeWallet(req.params.userId);
  if (!w) throw new AppError('Wallet not found', 404);
  return ok(res, w, 'Wallet unfrozen');
});

// ─────────────────────────────────────────────────────────────
// 6. LIMITS & COMMISSIONS
// ─────────────────────────────────────────────────────────────
export const listLimits = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await TransactionLimit.find().sort({ scope: 1 });
  return ok(res, rows);
});

export const upsertLimit = asyncHandler(async (req: Request, res: Response) => {
  const { scope, userId, service, limits } = req.body;
  const filter: any = { scope };
  if (userId) filter.userId = userId;
  if (service) filter.service = service;
  const row = await TransactionLimit.findOneAndUpdate(
    filter,
    { $set: { limits } },
    { new: true, upsert: true },
  );
  return ok(res, row, 'Limits saved');
});

export const listCommissions = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await Commission.find().sort({ service: 1 });
  return ok(res, rows);
});

export const upsertCommission = asyncHandler(async (req: Request, res: Response) => {
  const { service, userSpecific, type, value, feeType, feeValue, enabled } = req.body;
  const filter: any = { service };
  if (userSpecific) filter.userSpecific = userSpecific;
  else filter.userSpecific = { $exists: false };
  const row = await Commission.findOneAndUpdate(
    filter,
    { $set: { type, value, feeType, feeValue, enabled: enabled ?? true } },
    { new: true, upsert: true },
  );
  return ok(res, row, 'Commission saved');
});

export const deleteCommission = asyncHandler(async (req: Request, res: Response) => {
  const c = await Commission.findByIdAndDelete(req.params.id);
  if (!c) throw new AppError('Commission not found', 404);
  return ok(res, null, 'Commission deleted');
});

// ═════════════════════════════════════════════════════════════
// 7. GIFT BOX MANAGEMENT
// ═════════════════════════════════════════════════════════════

export const createGiftBox = asyncHandler(async (req: any, res: Response) => {
  const {
    userId,
    rewardPointsUsed,
    bonusAmount,
    paymentAmount,
    title,
    description,
    expiresAt,
  } = req.body;

  if (!userId) throw new AppError('userId is required', 400);
  if (rewardPointsUsed === undefined || rewardPointsUsed < 0) {
    throw new AppError('rewardPointsUsed must be >= 0', 400);
  }
  if (bonusAmount === undefined || bonusAmount <= 0) {
    throw new AppError('bonusAmount must be > 0', 400);
  }

  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', 404);

  const box = await giftBoxService.createGiftBox({
    userId,
    rewardPointsUsed: Number(rewardPointsUsed),
    bonusAmount: Number(bonusAmount),
    paymentAmount: Number(paymentAmount || 0),
    title,
    description,
    expiresAt: expiresAt ? new Date(expiresAt) : undefined,
    createdBy: req.user.sub,
  });

  return ok(res, box, 'Gift box created successfully', 201);
});

export const listGiftBoxes = asyncHandler(async (req: Request, res: Response) => {
  const { userId, status } = req.query as any;
  const filter: any = {};
  if (userId) filter.userId = userId;
  if (status) filter.status = status;

  const rows = await GiftBox.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('userId', 'fullName phone userId')
    .populate('createdBy', 'fullName role');

  return ok(res, rows);
});

export const setRewardPoints = asyncHandler(async (req: any, res: Response) => {
  const { userId, points } = req.body;
  if (!userId) throw new AppError('userId is required', 400);
  if (points === undefined || points < 0) {
    throw new AppError('points must be >= 0', 400);
  }

  const data = await giftBoxService.setRewardPoints(userId, Number(points));
  return ok(res, data, 'Reward points updated');
});

export const adjustRewardPoints = asyncHandler(async (req: any, res: Response) => {
  const { userId, delta } = req.body;
  if (!userId) throw new AppError('userId is required', 400);
  if (delta === undefined || delta === 0) {
    throw new AppError('delta must be non-zero', 400);
  }

  const data = await giftBoxService.adjustRewardPoints(userId, Number(delta));
  return ok(res, data, 'Reward points adjusted');
});

export const deleteGiftBox = asyncHandler(async (req: Request, res: Response) => {
  const box = await GiftBox.findByIdAndDelete(req.params.id);
  if (!box) throw new AppError('Gift box not found', 404);
  return ok(res, { deletedId: req.params.id }, 'Gift box deleted');
});