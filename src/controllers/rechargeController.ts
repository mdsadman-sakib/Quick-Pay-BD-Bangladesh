// 📁 src/controllers/rechargeController.ts
import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/rechargeService';

import { withIdempotency } from '../utils/idempotency';
import Recharge from '../models/Recharge';

export const create = asyncHandler(async (req: any, res: Response) => {
  const key = req.header('Idempotency-Key');
  const result = await withIdempotency(key, 'recharge', () =>
    svc.createRecharge(req.user.sub, req.body),
  );
  return ok(res, result, 'Recharge successful');
});

export const history = asyncHandler(async (req: any, res: Response) => {
  const rows = await Recharge.find({ userId: req.user.sub })   // ✅ FIX
    .sort({ createdAt: -1 })
    .limit(100);
  return ok(res, rows);
});