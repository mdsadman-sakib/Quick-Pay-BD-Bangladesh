import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import BillPayment from '../models/BillPayment';
import User from '../models/User';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from './ledgerService';
import { verifyTransactionPin } from './authService';
import { calculateCharges } from './commissionService';
import { assertServiceEnabled } from './serviceToggleService';
import { notify, notifyAdmin } from './notificationService';

export const payBill = async (
  userId: string,
  input: {
    category: string;
    accountNumber: string;
    amount: number;
    pin: string;
  },
) => {
  await assertServiceEnabled('PAY_BILL');
  await verifyTransactionPin(userId, input.pin);
  const { fee } = await calculateCharges('PAY_BILL', input.amount, userId);
  const total = input.amount + fee;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet missing', 500);
    if (wallet.availableBalance < total)
      throw new AppError('Insufficient balance', 400);

    const reference = txId();

    await Transaction.create(
      [
        {
          transactionId: reference,
          type: 'BILL_PAYMENT',
          status: 'COMPLETED',
          amount: input.amount,
          fee,
          senderId: userId,
          description: `${input.category} bill – ${input.accountNumber}`,
          metadata: {
            category: input.category,
            accountNumber: input.accountNumber,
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
      reference: `Bill:${reference}`,
      metadata: {
        category: input.category,
        accountNumber: input.accountNumber,
      },
    });

    await BillPayment.create(
      [
        {
          userId,
          category: input.category,
          accountNumber: input.accountNumber,
          amount: input.amount,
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
        '✅ Bill Payment সফল',
        `৳${(input.amount / 100).toLocaleString('en-BD')} — ${
          input.category
        } bill (${input.accountNumber}) সফলভাবে পেমেন্ট হয়েছে।${
          fee > 0 ? ` Fee: ৳${(fee / 100).toLocaleString('en-BD')}` : ''
        }`,
        'BILL_PAYMENT',
        {
          transactionId: reference,
          amount: input.amount,
          fee,
          category: input.category,
          accountNumber: input.accountNumber,
        },
      );
    } catch (e: any) {
      console.error('[notify] bill user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      const user = await User.findById(userId).select('fullName phone');
      await notifyAdmin(
        '📄 নতুন Bill Payment',
        `${user?.fullName || 'User'} (${user?.phone || ''}) — ৳${(
          input.amount / 100
        ).toLocaleString('en-BD')} ${input.category}`,
        'BILL_PAYMENT_ADMIN',
        {
          transactionId: reference,
          userId,
          amount: input.amount,
          fee,
          category: input.category,
          accountNumber: input.accountNumber,
          userName: user?.fullName,
          userPhone: user?.phone,
        },
      );
    } catch (e: any) {
      console.error('[notify] bill admin push failed:', e.message);
    }

    return { reference, amount: input.amount, fee };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};