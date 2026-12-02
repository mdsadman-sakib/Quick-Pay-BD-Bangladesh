import mongoose from 'mongoose';
import AddMoneyRequest from '../models/AddMoneyRequest';
import Transaction from '../models/Transaction';
import Wallet from '../models/Wallet';
import User from '../models/User';
import Notification from '../models/Notification';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from './ledgerService';
import { assertWithinLimits } from './limitsService';
import { verifyTransactionPin } from './authService';
import { sendPushToAdmins, sendPushToUser } from './pushService';

// ═════════════════════════════════════════════════════════════
// 1. CREATE ADD MONEY REQUEST (user)
// ═════════════════════════════════════════════════════════════
export const createAddMoneyRequest = async (
  userId: string,
  input: {
    amount: number;
    paymentMethod: string;
    senderNumber: string;
    transactionRef: string;
    proofUrl?: string;
    pin: string;
  },
) => {
  await verifyTransactionPin(userId, input.pin);
  await assertWithinLimits({
    service: 'ADD_MONEY',
    userId,
    amount: input.amount,
  });

  const dup = await AddMoneyRequest.findOne({
    transactionRef: input.transactionRef,
    paymentMethod: input.paymentMethod,
  });
  if (dup) throw new AppError('Duplicate transaction reference', 409);

  const requestDoc = await AddMoneyRequest.create({
    userId,
    amount: input.amount,
    paymentMethod: input.paymentMethod,
    senderNumber: input.senderNumber || 'N/A',
    transactionRef: input.transactionRef,
    proofUrl: input.proofUrl,
    status: 'PENDING',
  });

  // ✅ User info
  const user = await User.findById(userId).select('fullName phone userId');

  // ✅ User notification (DB save + push)
  try {
    await Notification.create({
      userId,
      title: '📥 Add Money Request জমা হয়েছে',
      body: `৳${(input.amount / 100).toFixed(
        2,
      )} request জমা হয়েছে। Admin approve করলে wallet এ যোগ হবে।`,
      type: 'ADD_MONEY_PENDING',
      meta: { requestId: String(requestDoc._id) },
    });

    await sendPushToUser(userId, {
      title: '📥 Add Money Request জমা হয়েছে',
      body: `৳${(input.amount / 100).toFixed(2)} request pending approval`,
      tag: `addmoney-user-${requestDoc._id}`,
      sound: '/sounds/notification.mp3',
      data: {
        type: 'ADD_MONEY_PENDING',
        requestId: String(requestDoc._id),
      },
      url: '/home',
    });
  } catch (e) {
    console.warn('[notify] user push failed:', (e as any)?.message);
  }

  // ✅ Admin notification (sound সহ)
  try {
    await sendPushToAdmins({
      title: '💰 নতুন Add Money Request',
      body: `${user?.fullName || 'User'} (${user?.phone || ''}) — ৳${(
        input.amount / 100
      ).toFixed(2)}`,
      tag: `addmoney-admin-${requestDoc._id}`,
      sound: '/sounds/notification.mp3',
      data: {
        type: 'ADD_MONEY_REQUEST',
        requestId: String(requestDoc._id),
        userId,
        amount: input.amount,
        userName: user?.fullName,
        userPhone: user?.phone,
      },
      url: '/add-money',
    });
  } catch (e) {
    console.warn('[notify] admin push failed:', (e as any)?.message);
  }

  return requestDoc;
};

// ═════════════════════════════════════════════════════════════
// 2. APPROVE ADD MONEY (admin)
// ═════════════════════════════════════════════════════════════
export const approveAddMoney = async (
  adminId: string,
  requestId: string,
  note?: string,
  approvedAmount?: number,
) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const requestDoc = await AddMoneyRequest.findById(requestId).session(
      session,
    );
    if (!requestDoc) throw new AppError('Request not found', 404);
    if (requestDoc.status === 'APPROVED')
      throw new AppError('Already approved', 409);
    if (requestDoc.status === 'REJECTED')
      throw new AppError('Cannot approve a rejected request', 409);

    const wallet = await Wallet.findOne({ userId: requestDoc.userId }).session(
      session,
    );
    if (!wallet) throw new AppError('User wallet not found', 404);

    const reference = txId();

    let finalAmount = Number(requestDoc.amount);
    if (approvedAmount && Number(approvedAmount) > 0) {
      finalAmount = Number(approvedAmount);
    }

    await Transaction.create(
      [
        {
          transactionId: reference,
          idempotencyKey: `ADMIN-APPROVE-${reference}`,
          type: 'ADD_MONEY',
          status: 'COMPLETED',
          amount: finalAmount,
          receiverId: requestDoc.userId,
          paymentMethod: requestDoc.paymentMethod || 'bKash',
          description: `Add money approved by admin`,
          metadata: {
            requestId: requestDoc._id,
            originalAmount: requestDoc.amount,
          },
        },
      ],
      { session },
    );

    await postLedger(session, {
      walletId: wallet._id as any,
      userId: requestDoc.userId as any,
      transactionRef: reference,
      direction: 'CREDIT',
      amount: finalAmount,
      reference: `AddMoney:${requestDoc._id}`,
      metadata: {
        adminId,
        requestId: requestDoc._id,
        originalAmount: requestDoc.amount,
      },
    });

    requestDoc.status = 'APPROVED';
    requestDoc.amount = finalAmount;
    requestDoc.reviewedBy = adminId as any;
    requestDoc.reviewedAt = new Date();
    requestDoc.transactionId = reference;
    if (note) requestDoc.internalNotes = note;
    await requestDoc.save({ session });

    // ✅ DB Notification (transaction এর ভিতরে save)
    await Notification.create(
      [
        {
          userId: requestDoc.userId,
          title: '✅ Add Money Approved',
          body: `৳${(finalAmount / 100).toFixed(2)} আপনার wallet এ যোগ হয়েছে।${
            note ? ` নোট: ${note}` : ''
          }`,
          type: 'ADD_MONEY_APPROVED',
          transactionId: reference,
          meta: {
            requestId: String(requestDoc._id),
            amount: finalAmount,
          },
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    // ✅ Admin push (sound)
    sendPushToAdmins({
      title: '✅ Add Money Approved',
      body: `৳${(finalAmount / 100).toFixed(2)} credited to user`,
      tag: `approve-admin-${requestDoc._id}`,
      sound: '/sounds/notification.mp3',
      data: {
        type: 'ADD_MONEY_APPROVED',
        requestId: String(requestDoc._id),
        amount: finalAmount,
      },
      url: '/add-money',
    }).catch((e) =>
      console.warn('[push] admin push failed:', e?.message),
    );

    // ✅ User push (sound)
    sendPushToUser(requestDoc.userId.toString(), {
      title: '💰 Money Added to Wallet',
      body: `৳${(finalAmount / 100).toFixed(2)} approved${
        note ? ` — ${note}` : ''
      }`,
      tag: `approve-user-${requestDoc._id}`,
      sound: '/sounds/notification.mp3',
      data: {
        type: 'ADD_MONEY_APPROVED',
        requestId: String(requestDoc._id),
        amount: finalAmount,
      },
      url: '/home',
    }).catch((e) => console.warn('[push] user push failed:', e?.message));

    return { reference, request: requestDoc.toObject() };
  } catch (e: any) {
    await session.abortTransaction();
    session.endSession();
    throw e instanceof AppError
      ? e
      : new AppError(e.message || 'Approval failed', 500);
  }
};

// ═════════════════════════════════════════════════════════════
// 3. REJECT ADD MONEY (admin)
// ═════════════════════════════════════════════════════════════
export const rejectAddMoney = async (
  adminId: string,
  requestId: string,
  reason: string,
) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    if (!reason || !reason.trim()) {
      throw new AppError('Rejection reason is required', 400);
    }

    const requestDoc = await AddMoneyRequest.findById(requestId).session(
      session,
    );
    if (!requestDoc) throw new AppError('Request not found', 404);
    if (requestDoc.status !== 'PENDING') {
      throw new AppError('Request is not pending', 400);
    }

    requestDoc.status = 'REJECTED';
    requestDoc.rejectionReason = reason;
    requestDoc.reviewedBy = adminId as any;
    requestDoc.reviewedAt = new Date();
    await requestDoc.save({ session });

    // ✅ DB Notification
    await Notification.create(
      [
        {
          userId: requestDoc.userId,
          title: '❌ Add Money Rejected',
          body: `আপনার add money request reject হয়েছে। কারণ: ${reason}`,
          type: 'ADD_MONEY_REJECTED',
          meta: {
            requestId: String(requestDoc._id),
            reason,
          },
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    // ✅ Admin push (sound)
    sendPushToAdmins({
      title: '❌ Add Money Rejected',
      body: `Request rejected: ${reason}`,
      tag: `reject-admin-${requestDoc._id}`,
      sound: '/sounds/notification.mp3',
      data: {
        type: 'ADD_MONEY_REJECTED',
        requestId: String(requestDoc._id),
        reason,
      },
      url: '/add-money',
    }).catch((e) =>
      console.warn('[push] admin push failed:', e?.message),
    );

    // ✅ User push (sound)
    sendPushToUser(requestDoc.userId.toString(), {
      title: '❌ Add Money Rejected',
      body: `কারণ: ${reason}`,
      tag: `reject-user-${requestDoc._id}`,
      sound: '/sounds/notification.mp3',
      data: {
        type: 'ADD_MONEY_REJECTED',
        requestId: String(requestDoc._id),
        reason,
      },
      url: '/home',
    }).catch((e) => console.warn('[push] user push failed:', e?.message));

    return requestDoc.toObject();
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};