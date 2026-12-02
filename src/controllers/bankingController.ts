import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/bankingService';
import BankTransfer from '../models/BankTransfer';
import Transaction from '../models/Transaction';
import Wallet from '../models/Wallet';

// ─────────────────────────────────────────────────────────────
// USER ENDPOINTS (Legacy - BankTransfer model)
// ─────────────────────────────────────────────────────────────
export const create = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.createBankTransfer(req.user.sub, req.body);
  return ok(res, result, 'Bank transfer request submitted');
});

export const history = asyncHandler(async (req: any, res: Response) => {
  const rows = await BankTransfer.find({ userId: req.user.sub }).sort({ createdAt: -1 });
  return ok(res, rows);
});

// ─────────────────────────────────────────────────────────────
// ✅ ADMIN ENDPOINT — Get All Bank Transfers with User + Balance
// ─────────────────────────────────────────────────────────────
export const getAllForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.query as any;
  const filter: any = { type: 'BANKING' };
  if (status) filter.status = status;

  const txns = await Transaction.find(filter)
    .populate('senderId', 'fullName phone userId location kycStatus createdAt')
    .sort({ createdAt: -1 });

  // Sender balance attach koro
  const senderIds = txns.map(t => (t.senderId as any)?._id).filter(Boolean);
  const wallets = await Wallet.find({ userId: { $in: senderIds } });
  const walletMap = new Map(
    wallets.map(w => [w.userId.toString(), w.availableBalance])
  );

  const result = txns.map(t => {
    const sender = t.senderId as any;
    const balance = sender ? walletMap.get(sender._id.toString()) || 0 : 0;
    return { ...t.toObject(), senderBalance: balance };
  });

  return ok(res, result);
});