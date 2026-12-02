import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import User from '../models/User';
import Transaction from '../models/Transaction';
import { AppError } from '../utils/AppError';
import { postLedger } from './ledgerService';
import { txId } from '../utils/ids';
import { verifyTransactionPin } from './authService';
import { notify, notifyAdmin } from './notificationService';

export const sendMoney = async (
  userId: string,
  input: {
    receiver: string;
    amount: number;
    pin: string;
    note?: string;
  },
) => {
  const { receiver: receiverPhone, amount, pin, note } = input;

  if (!receiverPhone) throw new AppError('Receiver phone required', 400);
  if (!amount || Number(amount) <= 0) throw new AppError('Invalid amount', 400);
  if (!pin) throw new AppError('PIN required', 400);

  await verifyTransactionPin(userId, pin);

  const finalAmount = Math.round(Number(amount) * 100);
  if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
    throw new AppError('Invalid amount', 400);
  }

  const receiver = await User.findOne({ phone: receiverPhone });
  if (!receiver) throw new AppError('Receiver not found', 404);
  if (receiver._id.toString() === userId) {
    throw new AppError('Cannot send to yourself', 400);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const senderWallet = await Wallet.findOne({ userId }).session(session);
    if (!senderWallet) throw new AppError('Sender wallet not found', 404);
    if (senderWallet.status === 'FROZEN') {
      throw new AppError('Your wallet is frozen', 403);
    }

    if (senderWallet.availableBalance < finalAmount) {
      const avail = (senderWallet.availableBalance / 100).toFixed(2);
      const need = (finalAmount / 100).toFixed(2);
      throw new AppError(
        `Insufficient balance. Available: ৳${avail}, Required: ৳${need}`,
        400,
      );
    }

    const receiverWallet = await Wallet.findOne({
      userId: receiver._id,
    }).session(session);
    if (!receiverWallet) throw new AppError('Receiver wallet not found', 404);

    const reference = txId();

    await postLedger(session, {
      walletId: senderWallet._id as any,
      userId: senderWallet.userId as any,
      transactionRef: reference,
      direction: 'DEBIT',
      amount: finalAmount,
      reference: `SendMoneyHold:${reference}`,
      metadata: {
        receiverId: receiver._id,
        receiverPhone,
        note,
        heldForApproval: true,
      },
    });

    const transaction = await Transaction.create(
      [
        {
          transactionId: reference,
          type: 'SEND_MONEY',
          status: 'PENDING',
          amount: finalAmount,
          senderId: userId,
          receiverId: receiver._id,
          description: note || 'Send money',
          metadata: {
            receiverPhone,
            note,
            debitedAt: new Date(),
            heldForApproval: true,
          },
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    // ✅ Sender notification
    await notify(
      userId,
      '💸 Send Money Request জমা হয়েছে',
      `৳${(finalAmount / 100).toFixed(2)} ${receiver.fullName} (${
        receiver.phone
      }) কে পাঠানোর request জমা হয়েছে। Admin approve করলে যাবে।`,
      'TRANSACTION',
      { transactionId: reference, amount: finalAmount },
    );

    // ✅ Admin notification
    const sender = await User.findById(userId).select('fullName phone');
    await notifyAdmin(
      '💸 নতুন Send Money Request',
      `${sender?.fullName || 'User'} (${
        sender?.phone || ''
      }) → ${receiver.fullName} (${receiver.phone}) — ৳${(
        finalAmount / 100
      ).toFixed(2)}`,
      'SEND_MONEY_REQUEST',
      {
        transactionId: reference,
        senderId: userId,
        receiverId: String(receiver._id),
        amount: finalAmount,
      },
    );

    return {
      reference,
      transaction: transaction[0],
      amount: finalAmount,
      receiver: {
        _id: receiver._id,
        fullName: receiver.fullName,
        phone: receiver.phone,
      },
      message:
        'Amount deducted. Waiting for admin approval. Receiver will be credited after approval.',
    };
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    throw e;
  }
};