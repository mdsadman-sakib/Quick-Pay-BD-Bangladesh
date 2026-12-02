import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/addMoneyService';
import AddMoneyRequest from '../models/AddMoneyRequest';

export const submit = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.createAddMoneyRequest(req.user.sub, req.body);
  return ok(res, result, 'Request submitted for review', 201);
});

export const myRequests = asyncHandler(async (req: any, res: Response) => {
  const list = await AddMoneyRequest.find({ userId: req.user.sub }).sort({ createdAt: -1 });
  return ok(res, list);
});

export const listForAdmin = asyncHandler(async (req: Request, res: Response) => {
  const { status, q } = req.query as any;
  const filter: any = {};
  if (status) filter.status = status;
  if (q) filter.transactionRef = new RegExp(q, 'i');
  const list = await AddMoneyRequest.find(filter)
    .populate('userId', 'fullName phone userId')
    .sort({ createdAt: -1 });
  return ok(res, list);
});

export const approve = asyncHandler(async (req: any, res: Response) => {
  const { note, approvedAmount } = req.body; 
  const safeAmount = (approvedAmount !== undefined && approvedAmount !== null) 
    ? Number(approvedAmount) 
    : undefined;

  const result = await svc.approveAddMoney(req.user.sub, req.params.id, note, safeAmount);
  return ok(res, result, 'Request approved and wallet credited');
});

export const reject = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.rejectAddMoney(req.user.sub, req.params.id, req.body.reason);
  return ok(res, result, 'Request rejected');
});