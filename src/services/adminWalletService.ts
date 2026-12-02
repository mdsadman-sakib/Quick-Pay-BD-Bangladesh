import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import LedgerEntry from '../models/LedgerEntry';
import AuditLog from '../models/AuditLog';
import Transaction from '../models/Transaction';
import User from '../models/User';
import { AppError } from '../utils/AppError';
import { postLedger } from './ledgerService';
import { txId } from '../utils/ids';
import { notify, notifyAdmin } from './notificationService';

// ─────────────────────────────────────────────────────────────
// 🔧 ADMIN WALLET ADJUSTMENT
// ─────────────────────────────────────────────────────────────
export const adjustWallet = async (params: {
  adminId: string;
  userId: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  reason: string;
  transactionRef?: string;
}) => {
  const { adminId, userId, direction, amount, reason, transactionRef } = params;

  // ── Validations ──
  if (!reason || reason.trim().length < 5) {
    throw new AppError('Reason required (min 5 chars)', 400);
  }
  if (!amount || amount <= 0) {
    throw new AppError('Amount must be greater than 0', 400);
  }
  if (!Number.isInteger(amount)) {
    throw new AppError('Amount must be integer (paisa)', 400);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // ── Wallet find ──
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet not found', 404);

    // ── Duplicate check ──
    const reference = transactionRef?.trim() || `ADJ-${txId()}`;
    const existingLedger = await LedgerEntry.findOne({
      transactionRef: reference,
    }).session(session);
    if (existingLedger) {
      throw new AppError('Duplicate transaction reference', 409);
    }

    // ── DEBIT — balance check ──
    if (direction === 'DEBIT' && wallet.availableBalance < amount) {
      throw new AppError(
        `Insufficient balance. Available: ৳${(
          wallet.availableBalance / 100
        ).toLocaleString('en-BD')}, Required: ৳${(amount / 100).toLocaleString(
          'en-BD',
        )}`,
        400,
      );
    }

    // ── Ledger entry (balance update) ──
    const { before, after } = await postLedger(session, {
      walletId: wallet._id as any,
      userId: userId as any,
      transactionRef: reference,
      direction,
      amount,
      reference: `AdminAdj:${reference}`,
      metadata: { adminId, reason },
    });

    // ═══════════════════════════════════════════════════════
    // Transaction create (user history-তে দেখাবে)
    // ═══════════════════════════════════════════════════════
    const isCredit = direction === 'CREDIT';

    await Transaction.create(
      [
        {
          transactionId: reference,
          type: isCredit ? 'ADD_MONEY' : 'SEND_MONEY',
          status: 'COMPLETED',
          amount,
          senderId: isCredit ? adminId : userId,
          receiverId: isCredit ? userId : adminId,
          paymentMethod: 'ADMIN_ADJUSTMENT',
          description: `Admin ${isCredit ? 'credited' : 'debited'}: ${reason}`,
          metadata: {
            adminAdjustment: true,
            adminId,
            direction,
            reason,
            reference,
            adminSide: true,
          },
        },
      ],
      { session },
    );

    // ── Audit log ──
    await AuditLog.create(
      [
        {
          actorType: 'ADMIN',
          actorId: adminId,
          action: 'WALLET_ADJUSTMENT',
          resourceType: 'Wallet',
          resourceId: String(wallet._id),
          before: { balance: before },
          after: { balance: after },
          ip: '',
          userAgent: '',
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    console.log(
      '%c✅ [adminWalletService] Adjustment complete',
      'background:#059669;color:#fff;padding:3px 8px;border-radius:4px;font-weight:bold',
      {
        reference,
        userId,
        direction,
        amount,
        before,
        after,
      },
    );

    // ═══════════════════════════════════════════════════════
    // ✅ User notification (sound)
    // ═══════════════════════════════════════════════════════
    try {
      const user = await User.findById(userId).select('fullName phone');

      await notify(
        userId,
        isCredit ? '💰 Balance যোগ হয়েছে' : '💸 Balance কাটা হয়েছে',
        `৳${(amount / 100).toLocaleString('en-BD')} ${
          isCredit ? 'যোগ' : 'কাটা'
        } হয়েছে। কারণ: ${reason}। নতুন balance: ৳${(
          after / 100
        ).toLocaleString('en-BD')}`,
        isCredit ? 'WALLET_CREDIT' : 'WALLET_DEBIT',
        {
          direction,
          amount,
          reason,
          reference,
          before,
          after,
        },
      );
    } catch (e: any) {
      console.error('[notify] wallet user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      const user = await User.findById(userId).select('fullName phone');
      await notifyAdmin(
        isCredit ? '💰 Wallet Credited' : '💸 Wallet Debited',
        `${user?.fullName || 'User'} (${user?.phone || ''}) — ৳${(
          amount / 100
        ).toLocaleString('en-BD')} ${isCredit ? 'credited' : 'debited'}`,
        'WALLET_ADJUSTMENT',
        {
          userId,
          direction,
          amount,
          reason,
          reference,
          userName: user?.fullName,
          userPhone: user?.phone,
        },
      );
    } catch (e: any) {
      console.error('[notify] wallet admin push failed:', e.message);
    }

    return { reference, before, after };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};

// ─────────────────────────────────────────────────────────────
// 📋 WALLET LEDGER
// ─────────────────────────────────────────────────────────────
export const walletLedger = (userId: string) =>
  LedgerEntry.find({ userId }).sort({ createdAt: -1 }).limit(500);

// ─────────────────────────────────────────────────────────────
// ❄️ FREEZE / UNFREEZE
// ─────────────────────────────────────────────────────────────
export const freezeWallet = async (userId: string) => {
  const wallet = await Wallet.findOneAndUpdate(
    { userId },
    { status: 'FROZEN' },
    { new: true },
  );

  if (wallet) {
    try {
      await notify(
        userId,
        '❄️ আপনার Wallet Freeze করা হয়েছে',
        'আপনার wallet সাময়িকভাবে freeze করা হয়েছে। লেনদেন করতে পারবেন না। বিস্তারিত জানতে support এ যোগাযোগ করুন।',
        'WALLET_FROZEN',
        { userId },
      );
    } catch (e: any) {
      console.error('[notify] wallet freeze push failed:', e.message);
    }
  }

  return wallet;
};

export const unfreezeWallet = async (userId: string) => {
  const wallet = await Wallet.findOneAndUpdate(
    { userId },
    { status: 'ACTIVE' },
    { new: true },
  );

  if (wallet) {
    try {
      await notify(
        userId,
        '✅ আপনার Wallet Unfreeze হয়েছে',
        'আপনার wallet আবার active করা হয়েছে। এখন লেনদেন করতে পারবেন।',
        'WALLET_UNFROZEN',
        { userId },
      );
    } catch (e: any) {
      console.error('[notify] wallet unfreeze push failed:', e.message);
    }
  }

  return wallet;
};