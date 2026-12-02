// 📁 src/controllers/transactionController.ts
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Transaction from '../models/Transaction';
import Wallet from '../models/Wallet';
import User from '../models/User';
import { asyncHandler } from '../utils/asyncHandler';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from '../services/ledgerService';
import { verifyTransactionPin } from '../services/authService';
import { ok } from '../utils/response';

// ═══════════════════════════════════════════════════════════════
// TYPE CONSTANTS
// ═══════════════════════════════════════════════════════════════
// ✅ টাকা সাথে সাথে কাটবে (admin approve লাগবে শুধু status COMPLETED করতে)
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

// ✅ শুধু ADD_MONEY admin approve করলে credit হবে
const PENDING_CREDIT_TYPES = ['ADD_MONEY'];

// ═══════════════════════════════════════════════════════════════
// 1. USER REQUEST SUBMIT
// ═══════════════════════════════════════════════════════════════
export const createRequest = asyncHandler(async (req: any, res: Response) => {
  const { type, amount, pin, details } = req.body;

  if (!type || !amount || !pin) {
    throw new AppError('Missing required fields', 400);
  }

  await verifyTransactionPin(req.user.sub, pin);

  const finalAmount = Math.round(Number(amount) * 100);
  if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
    throw new AppError('Invalid amount', 400);
  }

  // ═════════════════════════════════════════════════════════════
  // ✅ ADD_MONEY → শুধু PENDING, balance change হবে না
  // ═════════════════════════════════════════════════════════════
  if (PENDING_CREDIT_TYPES.includes(type)) {
    const transaction = await Transaction.create({
      transactionId: txId(),
      type,
      status: 'PENDING',
      amount: finalAmount,
      senderId: req.user.sub,
      paymentMethod:
        details?.paymentMethod ||
        details?.sourceProvider ||
        req.body.paymentMethod ||
        req.body.sourceProvider,
      description:
        details?.displayLabel ||
        (details?.paymentMethod ? `${details.paymentMethod} → Admin` : undefined),
      metadata: {
        ...(details || {}),
        provider:
          details?.provider ||
          details?.paymentMethod ||
          details?.sourceProvider ||
          undefined,
      },
    });

    return ok(res, transaction, 'Request submitted for admin approval', 201);
  }

  // ═════════════════════════════════════════════════════════════
  // ✅ INSTANT DEBIT — টাকা সাথে সাথে কাটবে
  // ═════════════════════════════════════════════════════════════
  if (INSTANT_DEBIT_TYPES.includes(type)) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // ── Sender wallet ──
      const senderWallet = await Wallet.findOne({ userId: req.user.sub }).session(session);
      if (!senderWallet) throw new AppError('Sender Wallet not found', 404);
      if (senderWallet.status === 'FROZEN') throw new AppError('Wallet is frozen', 403);

      if (senderWallet.availableBalance < finalAmount) {
        const avail = (senderWallet.availableBalance / 100).toFixed(2);
        const need = (finalAmount / 100).toFixed(2);
        throw new AppError(
          `Insufficient balance. Available: ৳${avail}, Required: ৳${need}`,
          400,
        );
      }

      // ── Receiver phone ──
      const receiverPhone =
        details?.receiver ||
        details?.mobile ||
        details?.receiverPhone ||
        undefined;

      // ✅ SELF-TRANSFER BLOCK — নিজের নাম্বারে পাঠানো যাবে না
      if (receiverPhone) {
        const myUser = await User.findById(req.user.sub).session(session);
        if (myUser && myUser.phone === receiverPhone) {
          throw new AppError(
            'নিজের নাম্বারে Send Money / Cashout করা যাবে না।',
            400,
          );
        }
        // ✅ যদি অন্য registered user হয়, সেটাও চেক করো
        const receiver = await User.findOne({ phone: receiverPhone }).session(session);
        if (receiver && receiver._id.toString() === req.user.sub) {
          throw new AppError('Cannot send to yourself', 400);
        }
      }

      // ── Provider ──
      const provider =
        details?.provider ||
        details?.providerName ||
        details?.paymentMethod ||
        details?.sourceProvider ||
        'bKash';

      const reference = txId();

      // ── ✅ SENDER DEBIT ──
      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: req.user.sub,
        transactionRef: reference,
        direction: 'DEBIT',
        amount: finalAmount,
        reference: `${type}:${reference}`,
        metadata: {
          receiverPhone,
          provider,
          type,
          heldForApproval: true,
          debitedAt: new Date().toISOString(),
        },
      });

      // ── Receiver ID resolve (registered হলে) ──
      let receiverId: any;
      if (receiverPhone) {
        const receiver = await User.findOne({ phone: receiverPhone }).session(session);
        if (receiver) receiverId = receiver._id;
      }

      // ── Transaction save ──
      const [transaction] = await Transaction.create(
        [
          {
            transactionId: reference,
            type,
            status: 'PENDING',
            amount: finalAmount,
            senderId: req.user.sub,
            receiverId,
            paymentMethod: provider,
            description:
              details?.displayLabel ||
              `${type.replace(/_/g, ' ')} via ${provider}`,
            metadata: {
              ...(details || {}),
              receiverPhone,
              provider,
              providerName: provider,
              debitedAt: new Date(),
              heldForApproval: true,
            },
          },
        ],
        { session },
      );

      await session.commitTransaction();
      return ok(
        res,
        transaction,
        'Amount deducted. Waiting for admin approval.',
        201,
      );
    } catch (e) {
      await session.abortTransaction();
      throw e;
    } finally {
      session.endSession();
    }
  }

  // ═════════════════════════════════════════════════════════════
  // ✅ Unknown type — PENDING only (safety fallback)
  // ═════════════════════════════════════════════════════════════
  const transaction = await Transaction.create({
    transactionId: txId(),
    type,
    status: 'PENDING',
    amount: finalAmount,
    senderId: req.user.sub,
    paymentMethod: details?.paymentMethod || details?.sourceProvider,
    description: details?.displayLabel,
    metadata: {
      ...(details || {}),
      provider:
        details?.provider ||
        details?.paymentMethod ||
        details?.sourceProvider ||
        undefined,
    },
  });

  return ok(res, transaction, 'Request submitted for admin approval', 201);
});

// ═══════════════════════════════════════════════════════════════
// 2. USER HISTORY
// ═══════════════════════════════════════════════════════════════
export const getMyHistory = asyncHandler(async (req: any, res: Response) => {
  const history = await Transaction.find({
    $or: [{ senderId: req.user.sub }, { receiverId: req.user.sub }],
  }).sort({ createdAt: -1 });
  return ok(res, history);
});

// ═══════════════════════════════════════════════════════════════
// 3. ADMIN — GET ALL
// ═══════════════════════════════════════════════════════════════
export const getAllTransactions = asyncHandler(async (req: Request, res: Response) => {
  const { status, type, provider } = req.query as any;
  const filter: any = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (provider) filter['metadata.provider'] = provider;

  const transactions = await Transaction.find(filter)
    .populate('senderId', 'fullName phone userId location kycStatus createdAt')
    .populate('receiverId', 'fullName phone userId')
    .sort({ createdAt: -1 });

  return ok(res, transactions);
});

// ═══════════════════════════════════════════════════════════════
// 4. ADMIN — GET PENDING
// ═══════════════════════════════════════════════════════════════
export const getPendingRequests = asyncHandler(async (req: Request, res: Response) => {
  const pending = await Transaction.find({ status: 'PENDING' })
    .populate('senderId', 'fullName phone userId location')
    .sort({ createdAt: -1 });
  return ok(res, pending);
});

// ═══════════════════════════════════════════════════════════════
// 5. ADMIN — UPDATE
// ═══════════════════════════════════════════════════════════════
export const updateTransaction = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { amount, status, details } = req.body;

  const txn = await Transaction.findById(id);
  if (!txn) throw new AppError('Transaction not found', 404);

  if (amount !== undefined && amount !== null) {
    const newAmount = Math.round(Number(amount) * 100);
    if (isNaN(newAmount) || newAmount <= 0) {
      throw new AppError('Invalid amount. Must be a positive number.', 400);
    }
    txn.amount = newAmount;
  }
  if (status) txn.status = status;
  if (details) txn.metadata = { ...txn.metadata, ...details };

  await txn.save();
  return ok(res, txn, 'Transaction updated successfully');
});

// ═══════════════════════════════════════════════════════════════
// 6. ADMIN — APPROVE
//    - SEND_MONEY → receiver CREDIT (sender already debited)
//    - ADD_MONEY  → sender CREDIT
//    - Others (instant debit) → শুধু status COMPLETED (কোনো ledger entry নয়)
//    - Admin amount কমালে → difference sender REFUND
// ═══════════════════════════════════════════════════════════════
export const approveRequest = asyncHandler(async (req: any, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const transaction = await Transaction.findById(req.params.id).session(session);
    if (!transaction) throw new AppError('Transaction not found', 404);
    if (transaction.status !== 'PENDING') throw new AppError('Already processed', 400);

    let finalAmount = transaction.amount;
    if (req.body.approvedAmount !== undefined && req.body.approvedAmount !== null) {
      const parsed = Math.round(Number(req.body.approvedAmount) * 100);
      if (!isNaN(parsed) && parsed > 0) finalAmount = parsed;
    }

    // ═══════════════════════════════════════════════════════════
    // ✅ SEND_MONEY — sender already debited, receiver credit
    // ═══════════════════════════════════════════════════════════
    if (transaction.type === 'SEND_MONEY') {
      let receiverId: any = transaction.receiverId;

      if (!receiverId) {
        const receiverPhone =
          transaction.metadata?.receiverPhone || transaction.metadata?.receiver;
        if (receiverPhone) {
          const receiver = await User.findOne({ phone: receiverPhone }).session(session);
          if (receiver) receiverId = receiver._id;
        }
      }

      if (!receiverId) {
        throw new AppError(
          'Receiver not found. Cannot approve. Reject this request to refund sender.',
          400,
        );
      }

      const receiverWallet = await Wallet.findOne({ userId: receiverId }).session(session);
      if (!receiverWallet) throw new AppError('Receiver wallet not found', 404);
      if (receiverWallet.status === 'FROZEN') {
        throw new AppError('Receiver wallet is frozen', 403);
      }

      // ✅ Receiver CREDIT
      await postLedger(session, {
        walletId: receiverWallet._id as any,
        userId: receiverId as any,
        transactionRef: transaction.transactionId,
        direction: 'CREDIT',
        amount: finalAmount,
        reference: `AdminApproved:${transaction._id}`,
        metadata: {
          adminId: req.user.sub,
          senderId: transaction.senderId,
          provider: transaction.metadata?.provider,
        },
      });

      // ✅ Admin amount কমালে — sender refund
      if (finalAmount < transaction.amount) {
        const senderWallet = await Wallet.findOne({
          userId: transaction.senderId,
        }).session(session);
        if (senderWallet) {
          await postLedger(session, {
            walletId: senderWallet._id as any,
            userId: transaction.senderId as any,
            transactionRef: transaction.transactionId,
            direction: 'CREDIT',
            amount: transaction.amount - finalAmount,
            reference: `AmountAdjustRefund:${transaction._id}`,
            metadata: {
              adminId: req.user.sub,
              reason: 'Approved amount less than requested',
            },
          });
        }
      }

      transaction.receiverId = receiverId;
      transaction.amount = finalAmount;
      transaction.status = 'COMPLETED';
      transaction.metadata = {
        ...transaction.metadata,
        approvedAt: new Date(),
        approvedBy: req.user.sub,
      };
      await transaction.save({ session });

      await session.commitTransaction();
      return ok(res, null, 'Send money approved — receiver credited');
    }

    // ═══════════════════════════════════════════════════════════
    // ✅ ADD_MONEY → sender CREDIT
    // ═══════════════════════════════════════════════════════════
    if (transaction.type === 'ADD_MONEY') {
      const senderWallet = await Wallet.findOne({
        userId: transaction.senderId,
      }).session(session);
      if (!senderWallet) throw new AppError('Sender Wallet not found', 404);

      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: transaction.senderId as any,
        transactionRef: transaction.transactionId,
        direction: 'CREDIT',
        amount: finalAmount,
        reference: `AdminApproved:${transaction._id}`,
        metadata: { adminId: req.user.sub },
      });

      transaction.amount = finalAmount;
      transaction.status = 'COMPLETED';
      transaction.metadata = {
        ...transaction.metadata,
        approvedAt: new Date(),
        approvedBy: req.user.sub,
      };
      await transaction.save({ session });

      await session.commitTransaction();
      return ok(res, null, 'Add money approved — user credited');
    }

    // ═══════════════════════════════════════════════════════════
    // ✅ OTHER INSTANT-DEBIT types — ইতিমধ্যে debit হয়েছে
    //    শুধু status COMPLETED, admin amount কমালে refund
    // ═══════════════════════════════════════════════════════════
    const senderWallet = await Wallet.findOne({
      userId: transaction.senderId,
    }).session(session);
    if (!senderWallet) throw new AppError('Sender Wallet not found', 404);

    // ✅ Admin amount কমালে — difference refund
    if (finalAmount < transaction.amount) {
      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: transaction.senderId as any,
        transactionRef: transaction.transactionId,
        direction: 'CREDIT',
        amount: transaction.amount - finalAmount,
        reference: `AmountAdjustRefund:${transaction._id}`,
        metadata: {
          adminId: req.user.sub,
          reason: 'Approved amount less than requested',
        },
      });
    }

    transaction.amount = finalAmount;
    transaction.status = 'COMPLETED';
    transaction.metadata = {
      ...transaction.metadata,
      approvedAt: new Date(),
      approvedBy: req.user.sub,
    };
    await transaction.save({ session });

    await session.commitTransaction();
    return ok(res, null, 'Transaction approved successfully');
  } catch (e: any) {
    await session.abortTransaction();
    console.error('❌ Approve Error:', e);
    throw e;
  } finally {
    session.endSession();
  }
});

// ═══════════════════════════════════════════════════════════════
// 7. ADMIN — REJECT
//    - PENDING instant-debit types → sender REFUND
//    - COMPLETED SEND_MONEY → reverse (legacy)
//    - ADD_MONEY PENDING → just REJECTED (কোনো refund নয়)
// ═══════════════════════════════════════════════════════════════
export const rejectRequest = asyncHandler(async (req: any, res: Response) => {
  const transaction = await Transaction.findById(req.params.id);
  if (!transaction) throw new AppError('Transaction not found', 404);

  const adminId = req.user?.sub;
  const reason = req.body.reason || 'Rejected by admin';

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // ═══════════════════════════════════════════════════════════
    // ✅ LEGACY: COMPLETED SEND_MONEY reversal
    // ═══════════════════════════════════════════════════════════
    if (transaction.type === 'SEND_MONEY' && transaction.status === 'COMPLETED') {
      const senderWallet = await Wallet.findOne({
        userId: transaction.senderId,
      }).session(session);
      if (!senderWallet) throw new AppError('Sender wallet not found', 404);

      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: transaction.senderId as any,
        transactionRef: transaction.transactionId,
        direction: 'CREDIT',
        amount: transaction.amount,
        reference: `Reversal:${transaction.transactionId}`,
        metadata: { adminId, reason, reversal: true },
      });

      if (transaction.receiverId) {
        const receiverWallet = await Wallet.findOne({
          userId: transaction.receiverId,
        }).session(session);
        if (receiverWallet) {
          if (receiverWallet.availableBalance < transaction.amount) {
            throw new AppError('Receiver has insufficient balance for reversal', 400);
          }
          await postLedger(session, {
            walletId: receiverWallet._id as any,
            userId: transaction.receiverId as any,
            transactionRef: transaction.transactionId,
            direction: 'DEBIT',
            amount: transaction.amount,
            reference: `Reversal:${transaction.transactionId}`,
            metadata: { adminId, reason, reversal: true },
          });
        }
      }

      transaction.status = 'REVERSED';
      transaction.metadata = {
        ...transaction.metadata,
        rejectionReason: reason,
        reversedAt: new Date(),
        reversedBy: adminId,
      };
      await transaction.save({ session });

      await session.commitTransaction();
      return ok(res, null, 'Transaction reversed successfully');
    }

    // ═══════════════════════════════════════════════════════════
    // ✅ PENDING REJECT
    // ═══════════════════════════════════════════════════════════
    if (transaction.status !== 'PENDING') {
      throw new AppError('Transaction cannot be rejected', 400);
    }

    // ✅ Instant-debit types — reject করলে sender refund
    if (INSTANT_DEBIT_TYPES.includes(transaction.type)) {
      const senderWallet = await Wallet.findOne({
        userId: transaction.senderId,
      }).session(session);
      if (!senderWallet) throw new AppError('Sender wallet not found', 404);

      await postLedger(session, {
        walletId: senderWallet._id as any,
        userId: transaction.senderId as any,
        transactionRef: transaction.transactionId,
        direction: 'CREDIT',
        amount: transaction.amount,
        reference: `Refund:${transaction.transactionId}`,
        metadata: {
          adminId,
          reason,
          refundType: `${transaction.type}_REJECT`,
          provider: transaction.metadata?.provider,
        },
      });
    }

    transaction.status = 'REJECTED';
    transaction.metadata = {
      ...transaction.metadata,
      rejectionReason: reason,
      refundedAt: new Date(),
      rejectedBy: adminId,
    };
    await transaction.save({ session });

    await session.commitTransaction();
    return ok(res, null, 'Transaction rejected and amount refunded');
  } catch (e) {
    await session.abortTransaction();
    throw e;
  } finally {
    session.endSession();
  }
});

// ═══════════════════════════════════════════════════════════════
// 8. ADMIN — DELETE
// ═══════════════════════════════════════════════════════════════
export const deleteTransaction = asyncHandler(async (req: Request, res: Response) => {
  const txn = await Transaction.findByIdAndDelete(req.params.id);
  if (!txn) throw new AppError('Transaction not found', 404);
  return ok(res, null, 'Transaction deleted successfully');
});