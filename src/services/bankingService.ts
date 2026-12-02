import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import BankTransfer from '../models/BankTransfer';
import User from '../models/User';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from './ledgerService';
import { verifyTransactionPin } from './authService';
import { assertServiceEnabled } from './serviceToggleService';
import { notify, notifyAdmin } from './notificationService';

// ═════════════════════════════════════════════════════════════
// USER: CREATE BANK TRANSFER
// ═════════════════════════════════════════════════════════════
export const createBankTransfer = async (
  userId: string,
  input: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    amount: number; // 👈 TAKA-তে আসছে (e.g. 1000 = ৳1000)
    pin: string;
  },
) => {
  await assertServiceEnabled('BANKING');
  await verifyTransactionPin(userId, input.pin);

  // ✅ Taka → Paisa conversion (DB-তে সব paisa-তে থাকে)
  const amountInPaisa = Math.round(Number(input.amount) * 100);

  if (!amountInPaisa || amountInPaisa < 100) {
    throw new AppError('সর্বনিম্ন ৳1 পাঠানো যাবে', 400);
  }

  // ✅ Fee = 0 (তুমি চাইছ না)
  const fee = 0;
  const total = amountInPaisa + fee;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet missing', 500);

    if (wallet.status === 'FROZEN') {
      throw new AppError('আপনার wallet freeze করা আছে', 403);
    }

    // ✅ Balance check — paisa-তে
    if (wallet.availableBalance < total) {
      throw new AppError(
        `পর্যাপ্ত ব্যালেন্স নেই। প্রয়োজন: ৳${(total / 100).toLocaleString(
          'en-BD',
        )}`,
        400,
      );
    }

    const reference = txId();

    // ✅ Transaction record
    await Transaction.create(
      [
        {
          transactionId: reference,
          type: 'BANKING',
          status: 'PENDING',
          amount: amountInPaisa, // paisa
          fee: 0,
          senderId: userId,
          description: `Bank transfer to ${input.bankName} • ${input.accountNumber}`,
          metadata: {
            bankName: input.bankName,
            accountNumber: input.accountNumber,
            customerName: input.accountName,
            accountName: input.accountName,
          },
        },
      ],
      { session },
    );

    // ⭐ CRITICAL: Wallet থেকে টাকা DEBIT
    await postLedger(session, {
      walletId: wallet._id as any,
      userId: userId as any,
      transactionRef: reference,
      direction: 'DEBIT',
      amount: total, // amount + fee (fee = 0)
      reference: `Bank:${reference}`,
      metadata: {
        bankName: input.bankName,
        accountNumber: input.accountNumber,
        amount: amountInPaisa,
        fee: 0,
        totalDebit: total,
      },
    });

    // ✅ Legacy BankTransfer record
    await BankTransfer.create(
      [
        {
          userId,
          bankName: input.bankName,
          accountNumber: input.accountNumber,
          accountName: input.accountName,
          amount: amountInPaisa,
          status: 'PENDING',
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
        '🏦 Bank Transfer Request জমা হয়েছে',
        `৳${(amountInPaisa / 100).toLocaleString('en-BD')} — ${
          input.bankName
        } (${input.accountNumber}) এ transfer request জমা হয়েছে।`,
        'BANKING_PENDING',
        {
          transactionId: reference,
          amount: amountInPaisa,
          fee: 0,
          bankName: input.bankName,
          accountNumber: input.accountNumber,
        },
      );
    } catch (e: any) {
      console.error('[notify] bank user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      const user = await User.findById(userId).select('fullName phone userId');
      await notifyAdmin(
        '🏦 নতুন Bank Transfer Request',
        `${user?.fullName || 'User'} (${user?.phone || ''}) — ৳${(
          amountInPaisa / 100
        ).toLocaleString('en-BD')} → ${input.bankName}`,
        'BANKING_REQUEST',
        {
          transactionId: reference,
          userId,
          amount: amountInPaisa,
          fee: 0,
          bankName: input.bankName,
          accountNumber: input.accountNumber,
          accountName: input.accountName,
          userName: user?.fullName,
          userPhone: user?.phone,
        },
      );
    } catch (e: any) {
      console.error('[notify] bank admin push failed:', e.message);
    }

    return {
      reference,
      amount: amountInPaisa,
      fee: 0,
      totalDebit: total,
    };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};

// ═════════════════════════════════════════════════════════════
// ADMIN: APPROVE BANK TRANSFER
// ═════════════════════════════════════════════════════════════
export const approveBankTransfer = async (
  transferId: string,
  adminId: string,
  note?: string,
) => {
  const transfer = await BankTransfer.findById(transferId);
  if (!transfer) throw new AppError('Bank transfer not found', 404);
  if (transfer.status !== 'PENDING')
    throw new AppError('Transfer is not pending', 400);

  if (!transfer.userId) {
    throw new AppError('Transfer has no associated user', 400);
  }

  transfer.status = 'COMPLETED';
  (transfer as any).reviewedBy = adminId;
  (transfer as any).reviewedAt = new Date();
  if (note) (transfer as any).note = note;
  await transfer.save();

  await Transaction.updateOne(
    { transactionId: transfer.transactionId },
    {
      $set: {
        status: 'COMPLETED',
        'metadata.approvedBy': adminId,
        'metadata.approvedAt': new Date(),
        'metadata.note': note,
      },
    },
  );

  // ✅ User notification — bank-style (admin শব্দ নেই)
  try {
    await notify(
      transfer.userId.toString(),
      '✅ Bank Transfer Successful',
      `৳${(transfer.amount / 100).toLocaleString('en-BD')} — ${
        transfer.bankName
      } এ আপনার transfer সফলভাবে সম্পন্ন হয়েছে।`,
      'BANKING_APPROVED',
      {
        transferId: String(transfer._id),
        transactionId: transfer.transactionId,
        amount: transfer.amount,
      },
    );
  } catch (e: any) {
    console.error('[notify] bank approve user push failed:', e.message);
  }

  // ✅ Admin notification
  try {
    await notifyAdmin(
      '✅ Bank Transfer Approved',
      `৳${(transfer.amount / 100).toLocaleString('en-BD')} approved`,
      'BANKING_APPROVED',
      { transferId: String(transfer._id) },
    );
  } catch (e: any) {
    console.error('[notify] bank approve admin push failed:', e.message);
  }

  return transfer;
};

// ═════════════════════════════════════════════════════════════
// ADMIN: REJECT BANK TRANSFER → refund
// ═════════════════════════════════════════════════════════════
export const rejectBankTransfer = async (
  transferId: string,
  adminId: string,
  reason: string,
) => {
  if (!reason?.trim()) throw new AppError('Reason required', 400);

  const transfer = await BankTransfer.findById(transferId);
  if (!transfer) throw new AppError('Bank transfer not found', 404);
  if (transfer.status !== 'PENDING')
    throw new AppError('Transfer is not pending', 400);

  if (!transfer.userId) {
    throw new AppError('Transfer has no associated user', 400);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const wallet = await Wallet.findOne({ userId: transfer.userId }).session(
      session,
    );
    if (!wallet) throw new AppError('Wallet not found', 404);

    const transaction = await Transaction.findOne({
      transactionId: transfer.transactionId,
    }).session(session);

    // ✅ Fee সবসময় 0, তাই refund = transfer.amount
    const refundAmount = transfer.amount + (transaction?.fee || 0);

    await postLedger(session, {
      walletId: wallet._id as any,
      userId: transfer.userId as any,
      transactionRef: transfer.transactionId,
      direction: 'CREDIT',
      amount: refundAmount,
      reference: `BankRefund:${transfer._id}`,
      metadata: { reason, rejectedBy: adminId },
    });

    transfer.status = 'REJECTED';
    (transfer as any).rejectionReason = reason;
    (transfer as any).reviewedBy = adminId;
    (transfer as any).reviewedAt = new Date();
    await transfer.save({ session });

    await Transaction.updateOne(
      { transactionId: transfer.transactionId },
      {
        $set: {
          status: 'REJECTED',
          'metadata.rejectedBy': adminId,
          'metadata.rejectedAt': new Date(),
          'metadata.rejectionReason': reason,
        },
      },
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    // ✅ User notification — bank-style (admin শব্দ নেই)
    try {
      await notify(
        transfer.userId.toString(),
        '❌ Bank Transfer Unsuccessful',
        `আপনার ৳${(refundAmount / 100).toLocaleString(
          'en-BD',
        )} bank transfer সম্পন্ন করা সম্ভব হয়নি। সম্পূর্ণ অর্থ আপনার wallet-এ ফেরত দেওয়া হয়েছে। বিস্তারিত জানতে support-এ যোগাযোগ করুন।`,
        'BANKING_REJECTED',
        {
          transferId: String(transfer._id),
          reason: 'Could not be processed',
          refundAmount,
        },
      );
    } catch (e: any) {
      console.error('[notify] bank reject user push failed:', e.message);
    }

    // ✅ Admin notification (internal — actual reason সহ)
    try {
      await notifyAdmin(
        '❌ Bank Transfer Rejected',
        `৳${(transfer.amount / 100).toLocaleString('en-BD')} — ${reason}`,
        'BANKING_REJECTED',
        { transferId: String(transfer._id), reason },
      );
    } catch (e: any) {
      console.error('[notify] bank reject admin push failed:', e.message);
    }

    return transfer;
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};