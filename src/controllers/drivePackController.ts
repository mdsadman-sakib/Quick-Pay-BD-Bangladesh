import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import DrivePackage from '../models/DrivePackage';
import * as svc from '../services/drivePackService';

export const listPackages = asyncHandler(async (req, res: Response) => {
  const { operator } = req.query as any;
  const rows = await DrivePackage.find({ enabled: true, ...(operator ? { operator } : {}) });
  return ok(res, rows);
});

export const purchase = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.purchaseDrivePack(req.user.sub, req.body);
  return ok(res, result, 'Drive pack purchased');
});