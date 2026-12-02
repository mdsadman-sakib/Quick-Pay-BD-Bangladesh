import mongoose from 'mongoose';
import DrivePackage from '../models/DrivePackage';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import User from '../models/User';
import { AppError } from '../utils/AppError';
import { postLedger } from './ledgerService';
import { txId } from '../utils/ids';
import { verifyTransactionPin } from './authService';
import { notify, notifyAdmin } from './notificationService';

export const purchaseDrivePack = async (
  userId: string,
  input: {
    packageId: string;
    mobile: string;
    pin: string;
    amount?: number;
    operator?: string;
    operatorName?: string;
    packageName?: string;
  },
) => {
  const {
    packageId,
    mobile,
    pin,
    amount,
    operator,
    operatorName,
    packageName,
  } = input;

  if (!packageId) throw new AppError('Package ID required', 400);
  if (!mobile) throw new AppError('Mobile number required', 400);
  if (!pin) throw new AppError('PIN required', 400);

  await verifyTransactionPin(userId, pin);

  // ✅ Try to find package from DB (if ObjectId) OR use frontend amount
  let pack: any = null;
  let finalAmount: number;

  if (mongoose.Types.ObjectId.isValid(packageId) && packageId.length === 24) {
    pack = await DrivePackage.findById(packageId);
    if (!pack) throw new AppError('Package not found', 404);
    if (!pack.enabled) throw new AppError('Package is disabled', 400);
    finalAmount = pack.price * 100;
  } else {
    if (!amount || Number(amount) <= 0) {
      throw new AppError('Amount required for this package', 400);
    }
    finalAmount = Math.round(Number(amount) * 100);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet not found', 404);
    if (wallet.status === 'FROZEN') throw new AppError('Wallet is frozen', 403);
    if (wallet.availableBalance < finalAmount) {
      const avail = (wallet.availableBalance / 100).toFixed(2);
      throw new AppError(`Insufficient balance. Available: ৳${avail}`, 400);
    }

    const reference = txId();

    await postLedger(session, {
      walletId: wallet._id as any,
      userId: wallet.userId as any,
      transactionRef: reference,
      direction: 'DEBIT',
      amount: finalAmount,
      reference: `DrivePack:${reference}`,
      metadata: {
        packageId,
        packageName: pack?.name || packageName,
        operator: pack?.operator || operator,
        operatorName,
        mobile,
      },
    });

    const transaction = await Transaction.create(
      [
        {
          transactionId: reference,
          type: 'DRIVE_PACK',
          status: 'COMPLETED',
          amount: finalAmount,
          senderId: userId,
          description: `${operatorName || operator} — ${
            pack?.name || packageName || 'Drive Pack'
          }`,
          metadata: {
            packageId,
            packageName: pack?.name || packageName,
            operator: pack?.operator || operator,
            operatorName,
            mobile,
            validity: pack?.validity,
          },
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    const finalPackName = pack?.name || packageName || 'Drive Pack';
    const finalOperator = pack?.operator || operator || operatorName || 'Operator';

    // ✅ User notification
    try {
      await notify(
        userId,
        '📦 Drive Pack Purchase সফল',
        `৳${(finalAmount / 100).toLocaleString('en-BD')} — ${finalPackName} (${mobile}) সফলভাবে কেনা হয়েছে।`,
        'DRIVE_PACK',
        {
          transactionId: reference,
          amount: finalAmount,
          packageName: finalPackName,
          operator: finalOperator,
          mobile,
        },
      );
    } catch (e: any) {
      console.error('[notify] drive pack user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      const user = await User.findById(userId).select('fullName phone');
      await notifyAdmin(
        '📦 নতুন Drive Pack Purchase',
        `${user?.fullName || 'User'} (${user?.phone || ''}) — ৳${(
          finalAmount / 100
        ).toLocaleString('en-BD')} ${finalPackName}`,
        'DRIVE_PACK_ADMIN',
        {
          transactionId: reference,
          userId,
          amount: finalAmount,
          packageName: finalPackName,
          operator: finalOperator,
          mobile,
          userName: user?.fullName,
          userPhone: user?.phone,
        },
      );
    } catch (e: any) {
      console.error('[notify] drive pack admin push failed:', e.message);
    }

    return {
      reference,
      transaction: transaction[0],
      amount: finalAmount,
      message: 'Drive pack purchased successfully',
    };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};