// src/controllers/adminNotificationController.ts
import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/notificationService';
import { AppError } from '../utils/AppError';

export const list = asyncHandler(async (req: any, res: Response) => {
  const rows = await svc.listMineAdmin(req.user.sub);
  return ok(res, rows);
});

export const unreadCount = asyncHandler(async (req: any, res: Response) => {
  const count = await svc.unreadCountAdmin(req.user.sub);
  return ok(res, { count });
});

export const markRead = asyncHandler(async (req: any, res: Response) => {
  const n = await svc.markReadAdmin(req.user.sub, req.params.id);
  if (!n) throw new AppError('Notification not found', 404);
  return ok(res, n);
});

export const markAllRead = asyncHandler(async (req: any, res: Response) => {
  await svc.markAllReadAdmin(req.user.sub);
  return ok(res, { ok: true });
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  const n = await svc.deleteNotificationAdmin(req.user.sub, req.params.id);
  if (!n) throw new AppError('Notification not found', 404);
  return ok(res, { deletedId: req.params.id });
});