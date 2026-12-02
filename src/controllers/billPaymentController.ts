import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/billPaymentService';
import BillPayment from '../models/BillPayment';

export const pay = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.payBill(req.user.sub, req.body);
  return ok(res, result, 'Bill paid');
});

export const history = asyncHandler(async (req: any, res: Response) => {
  const rows = await BillPayment.find({ userId: req.user.sub }).sort({ createdAt: -1 });
  return ok(res, rows);
});