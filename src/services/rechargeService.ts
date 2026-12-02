import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import Recharge from '../models/Recharge';
import User from '../models/User';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from './ledgerService';
import { assertWithinLimits } from './limitsService';
import { calculateCharges } from './commissionService';
import { verifyTransactionPin } from './authService';
import { assertServiceEnabled } from './serviceToggleService';
import RechargePackage from '../models/RechargePackage';
import { notify, notifyAdmin } from './notificationService';

export const createRecharge = async (
  userId: string,
  input: {
    operator: string;
    mobile: string;
    type: 'PREPAID' | 'POSTPAID';
    amount?: number;
    pin: string;
    packageId?: string;
  },
) => {
  await assertServiceEnabled('RECHARGE');
  await verifyTransactionPin(userId, input.pin);

  // ── Amount resolve ──
  let finalAmount: number; // paisa
  let packageName: string | undefined;

  if (input.packageId) {
    const pack = await RechargePackage.findById(input.packageId);
    if (!pack) throw new AppError('Package not found', 404);
    if (!pack.enabled) throw new AppError('Package is disabled', 400);
    finalAmount = Math.round(Number(pack.amount) * 100);
    packageName = pack.name;
  } else {
    if (!input.amount || Number(input.amount) <= 0) {
      throw new AppError('Amount required', 400);
    }
    finalAmount = Math.round(Number(input.amount) * 100);
  }

  await assertWithinLimits({
    service: 'RECHARGE',
    userId,
    amount: finalAmount,
  });

  const { fee } = await calculateCharges('RECHARGE', finalAmount, userId);
  const total = finalAmount + fee;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet missing', 500);
    if (wallet.status === 'FROZEN') throw new AppError('Wallet is frozen', 403);
    if (wallet.availableBalance < total) {
      const avail = (wallet.availableBalance / 100).toFixed(2);
      const need = (total / 100).toFixed(2);
      throw new AppError(
        `Insufficient balance. Available: ৳${avail}, Required: ৳${need}`,
        400,
      );
    }

    const reference = txId();

    await Transaction.create(
      [
        {
          transactionId: reference,
          type: 'RECHARGE',
          status: 'COMPLETED',
          amount: finalAmount,
          fee,
          senderId: userId,
          description: `${input.operator} recharge to ${input.mobile}${
            packageName ? ` — ${packageName}` : ''
          }`,
          metadata: {
            operator: input.operator,
            mobile: input.mobile,
            type: input.type,
            packageId: input.packageId,
            packageName,
            fee,
          },
        },
      ],
      { session },
    );

    await postLedger(session, {
      walletId: wallet._id as any,
      userId: userId as any,
      transactionRef: reference,
      direction: 'DEBIT',
      amount: total,
      reference: `Recharge:${reference}`,
      metadata: {
        operator: input.operator,
        mobile: input.mobile,
        packageName,
      },
    });

    await Recharge.create(
      [
        {
          userId,
          operator: input.operator,
          mobile: input.mobile,
          type: input.type,
          amount: finalAmount,
          status: 'COMPLETED',
          transactionId: reference,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    // ✅ User notification
    try {
      await notify(
        userId,
        '📱 Recharge সফল',
        `৳${(finalAmount / 100).toLocaleString('en-BD')} — ${
          input.operator
        } (${input.mobile})${
          packageName ? ` — ${packageName}` : ''
        } সফলভাবে recharge হয়েছে।${
          fee > 0 ? ` Fee: ৳${(fee / 100).toLocaleString('en-BD')}` : ''
        }`,
        'RECHARGE',
        {
          transactionId: reference,
          amount: finalAmount,
          fee,
          operator: input.operator,
          mobile: input.mobile,
          packageName,
        },
      );
    } catch (e: any) {
      console.error('[notify] recharge user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      const user = await User.findById(userId).select('fullName phone');
      await notifyAdmin(
        '📱 নতুন Recharge',
        `${user?.fullName || 'User'} (${user?.phone || ''}) — ৳${(
          finalAmount / 100
        ).toLocaleString('en-BD')} ${input.operator}`,
        'RECHARGE_ADMIN',
        {
          transactionId: reference,
          userId,
          amount: finalAmount,
          fee,
          operator: input.operator,
          mobile: input.mobile,
          packageName,
          userName: user?.fullName,
          userPhone: user?.phone,
        },
      );
    } catch (e: any) {
      console.error('[notify] recharge admin push failed:', e.message);
    }

    return { reference, amount: finalAmount, fee, packageName };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};