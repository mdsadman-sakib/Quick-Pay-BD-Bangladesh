// 📁 src/services/ledgerService.ts
import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import LedgerEntry from '../models/LedgerEntry';
import { AppError } from '../utils/AppError';

export const postLedger = async (
  session: mongoose.ClientSession,
  params: {
    walletId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    transactionRef: string;
    direction: 'DEBIT' | 'CREDIT';
    amount: number;
    reference: string;
    metadata?: Record<string, any>;
  },
) => {
  const wallet = await Wallet.findById(params.walletId).session(session);
  if (!wallet) throw new AppError('Wallet not found', 404);
  if (wallet.status === 'FROZEN') throw new AppError('Wallet is frozen', 403);

  const before = wallet.availableBalance;
  const after =
    params.direction === 'CREDIT'
      ? before + params.amount
      : before - params.amount;

  if (after < 0) throw new AppError('Insufficient wallet balance', 400);

  wallet.availableBalance = after;
  await wallet.save({ session });

  await LedgerEntry.create(
    [
      {
        walletId: wallet._id,
        userId: params.userId,
        transactionRef: params.transactionRef,
        direction: params.direction,
        amount: params.amount,
        balanceBefore: before,
        balanceAfter: after,
        reference: params.reference,
        metadata: params.metadata,
      },
    ],
    { session },
  );

  // ✅ Debug log
  console.log(
    `💰 [LEDGER] ${params.direction} ৳${(params.amount / 100).toFixed(2)} | ${params.reference} | ${(before / 100).toFixed(2)} → ${(after / 100).toFixed(2)}`,
  );

  return { before, after };
};