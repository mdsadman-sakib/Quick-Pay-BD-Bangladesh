import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/akashBillService';
import AkashPayment from '../models/AkashPayment';

export const pay = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.payAkashBill(req.user.sub, req.body);
  return ok(res, result, 'Akash bill paid');
});

export const history = asyncHandler(async (req: any, res: Response) => {
  const rows = await AkashPayment.find({ userId: req.user.sub }).sort({ createdAt: -1 });
  return ok(res, rows);
});