import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import Product from '../models/Product';
import Order from '../models/Order';
import * as svc from '../services/ecommerceService';

export const listProducts = asyncHandler(async (_req, res: Response) => {
  const rows = await Product.find({ enabled: true }).sort({ createdAt: -1 });
  return ok(res, rows);
});

export const placeOrder = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.placeOrder(req.user.sub, req.body);
  return ok(res, result, 'Order placed');
});

export const myOrders = asyncHandler(async (req: any, res: Response) => {
  const rows = await Order.find({ userId: req.user.sub }).sort({ createdAt: -1 });
  return ok(res, rows);
});