// 📁 src/controllers/walletController.ts
import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import Wallet from '../models/Wallet';
import LedgerEntry from '../models/LedgerEntry';
import { withIdempotency } from '../utils/idempotency';
import * as sendMoneyService from '../services/sendMoneyService';

// ═══════════════════════════════════════════════════════════════
// GET WALLET
// ═══════════════════════════════════════════════════════════════
export const getWallet = asyncHandler(async (req: any, res: Response) => {
  const wallet = await Wallet.findOne({ userId: req.user.sub });
  return ok(res, wallet);
});

// ═══════════════════════════════════════════════════════════════
// GET LEDGER
// ═══════════════════════════════════════════════════════════════
export const getLedger = asyncHandler(async (req: any, res: Response) => {
  const rows = await LedgerEntry.find({ userId: req.user.sub })
    .sort({ createdAt: -1 })
    .limit(200);
  return ok(res, rows);
});

// ═══════════════════════════════════════════════════════════════
// SEND MONEY — instant DEBIT (hold), status PENDING
// ═══════════════════════════════════════════════════════════════
export const sendMoney = asyncHandler(async (req: any, res: Response) => {
  const key = req.header('Idempotency-Key');
  const result = await withIdempotency(key, 'send-money', () =>
    sendMoneyService.sendMoney(req.user.sub, req.body),
  );
  return ok(
    res,
    result,
    result?.message || 'Amount deducted. Waiting for admin approval.',
  );
});