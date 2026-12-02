import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import AkashPayment from '../models/AkashPayment';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from './ledgerService';
import { verifyTransactionPin } from './authService';
import { assertServiceEnabled } from './serviceToggleService';
import { notify, notifyAdmin } from './notificationService';

export const payAkashBill = async (
  userId: string,
  input: {
    customerId: string;
    packageName: string;
    amount: number;
    pin: string;
  },
) => {
  await assertServiceEnabled('AKASH_BILL');
  await verifyTransactionPin(userId, input.pin);

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet missing', 500);
    if (wallet.availableBalance < input.amount)
      throw new AppError('Insufficient balance', 400);

    const reference = txId();

    await Transaction.create(
      [
        {
          transactionId: reference,
          type: 'AKASH_BILL',
          status: 'COMPLETED',
          amount: input.amount,
          senderId: userId,
          description: `Akash bill ${input.customerId} – ${input.packageName}`,
          metadata: {
            customerId: input.customerId,
            packageName: input.packageName,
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
      amount: input.amount,
      reference: `Akash:${reference}`,
    });

    await AkashPayment.create(
      [
        {
          userId,
          customerId: input.customerId,
          packageName: input.packageName,
          amount: input.amount,
          status: 'COMPLETED',
          transactionId: reference,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    // ✅ User notification (sound)
    try {
      await notify(
        userId,
        '✅ Akash Bill Payment সফল',
        `৳${(input.amount / 100).toLocaleString('en-BD')} — ${
          input.packageName
        } (${input.customerId}) সফলভাবে পেমেন্ট হয়েছে।`,
        'AKASH_BILL',
        {
          transactionId: reference,
          amount: input.amount,
          customerId: input.customerId,
          packageName: input.packageName,
        },
      );
    } catch (e: any) {
      console.error('[notify] akash bill user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      await notifyAdmin(
        '📱 Akash Bill Payment',
        `৳${(input.amount / 100).toLocaleString('en-BD')} — ${
          input.packageName
        } (${input.customerId})`,
        'AKASH_BILL_ADMIN',
        {
          transactionId: reference,
          userId,
          amount: input.amount,
          customerId: input.customerId,
          packageName: input.packageName,
        },
      );
    } catch (e: any) {
      console.error('[notify] akash bill admin push failed:', e.message);
    }

    return { reference, amount: input.amount };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};