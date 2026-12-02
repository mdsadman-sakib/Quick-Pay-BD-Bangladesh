import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok, fail } from '../utils/response';
import Service from '../models/Service';
import { AppError } from '../utils/AppError';

export const list = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await Service.find().sort({ key: 1 });
  return ok(res, rows);
});

export const toggle = asyncHandler(async (req: Request, res: Response) => {
  const { key } = req.params;
  const { enabled } = req.body as { enabled: boolean };
  const row = await Service.findOneAndUpdate({ key }, { enabled }, { new: true });
  if (!row) throw new AppError('Service not found', 404);
  return ok(res, row, `Service ${key} ${enabled ? 'enabled' : 'disabled'}`);
});

// ✅ Ei notun function ta add koro
export const create = asyncHandler(async (req: Request, res: Response) => {
  const { key, name } = req.body;
  if (!key || !name) return fail(res, 'Key and Name are required', 400);
  
  const formattedKey = key.toUpperCase().replace(/\s+/g, '_');
  const exists = await Service.findOne({ key: formattedKey });
  if (exists) throw new AppError('Service already exists', 409);

  const svc = await Service.create({ key: formattedKey, name: name.toUpperCase(), enabled: true });
  return ok(res, svc, 'Service created successfully', 201);
});

// ✅ Ei notun function ta add koro
export const remove = asyncHandler(async (req: Request, res: Response) => {
  const svc = await Service.findByIdAndDelete(req.params.id);
  if (!svc) throw new AppError('Service not found', 404);
  return ok(res, null, 'Service deleted successfully');
});