// 📁 src/controllers/rechargePackageController.ts
import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';

import { AppError } from '../utils/AppError';
import RechargePackage from '../models/RechargePackage';

// PUBLIC — list active packages
export const listPackages = asyncHandler(async (req: Request, res: Response) => {
  const { operator } = req.query as any;
  const filter: any = { enabled: true };
  if (operator) filter.operator = operator;
  const rows = await RechargePackage.find(filter).sort({ amount: 1 });
  return ok(res, rows);
});

// ADMIN — list all packages
export const adminListPackages = asyncHandler(async (req: Request, res: Response) => {
  const { operator } = req.query as any;
  const filter: any = {};
  if (operator) filter.operator = operator;
  const rows = await RechargePackage.find(filter).sort({ createdAt: -1 });
  return ok(res, rows);
});

// ADMIN — get single
export const getPackage = asyncHandler(async (req: Request, res: Response) => {
  const pack = await RechargePackage.findById(req.params.id);
  if (!pack) throw new AppError('Package not found', 404);
  return ok(res, pack);
});

// ADMIN — create package
export const createPackage = asyncHandler(async (req: Request, res: Response) => {
  const { operator, name, amount, validity, type, description, enabled } = req.body;

  const trimmedName = String(name || '').trim();
  const trimmedValidity = String(validity || '').trim();
  const numAmount = Number(amount);

  if (!operator || !trimmedName || !trimmedValidity || !amount) {
    throw new AppError('Operator, name, amount, validity required', 400);
  }
  if (isNaN(numAmount) || numAmount <= 0) {
    throw new AppError('Amount must be a positive number', 400);
  }

  const pack = await RechargePackage.create({
    operator: String(operator).toLowerCase().trim(),
    name: trimmedName,
    amount: numAmount,
    validity: trimmedValidity,
    type: type || 'PREPAID',
    description: description ? String(description).trim() : undefined,
    enabled: enabled !== false,
  });

  return ok(res, pack, 'Package created', 201);
});

// ADMIN — update package
export const updatePackage = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const pack = await RechargePackage.findById(id);
  if (!pack) throw new AppError('Package not found', 404);

  const { operator, name, amount, validity, type, description, enabled } = req.body;

  if (operator !== undefined) pack.operator = String(operator).toLowerCase().trim();
  if (name !== undefined) pack.name = String(name).trim();
  if (amount !== undefined) {
    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      throw new AppError('Amount must be a positive number', 400);
    }
    pack.amount = numericAmount;
  }
  if (validity !== undefined) pack.validity = String(validity).trim();
  if (type !== undefined) pack.type = type;
  if (description !== undefined) pack.description = description ? String(description).trim() : '';
  if (enabled !== undefined) pack.enabled = Boolean(enabled);

  await pack.save();
  return ok(res, pack, 'Package updated');
});

// ADMIN — toggle
export const togglePackage = asyncHandler(async (req: Request, res: Response) => {
  const pack = await RechargePackage.findById(req.params.id);
  if (!pack) throw new AppError('Package not found', 404);
  pack.enabled = !pack.enabled;
  await pack.save();
  return ok(res, pack, `Package ${pack.enabled ? 'enabled' : 'disabled'}`);
});

// ADMIN — delete
export const deletePackage = asyncHandler(async (req: Request, res: Response) => {
  const pack = await RechargePackage.findByIdAndDelete(req.params.id);
  if (!pack) throw new AppError('Package not found', 404);
  return ok(res, null, 'Package deleted');
});

// ADMIN — stats
export const packageStats = asyncHandler(async (req: Request, res: Response) => {
  const stats = await RechargePackage.aggregate([
    {
      $group: {
        _id: '$operator',
        total: { $sum: 1 },
        enabled: { $sum: { $cond: ['$enabled', 1, 0] } },
        disabled: { $sum: { $cond: ['$enabled', 0, 1] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const overall = await RechargePackage.aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        enabled: { $sum: { $cond: ['$enabled', 1, 0] } },
      },
    },
  ]);

  return ok(res, {
    byOperator: stats,
    overall: overall[0] || { total: 0, enabled: 0 },
  });
});