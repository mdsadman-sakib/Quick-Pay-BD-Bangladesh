import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/notificationService';

export const myList = asyncHandler(async (req: any, res: Response) => {
  const rows = await svc.listMine(req.user.sub);
  return ok(res, rows);
});

export const markRead = asyncHandler(async (req: any, res: Response) => {
  const row = await svc.markRead(req.user.sub, req.params.id);
  return ok(res, row);
});

export const markAllRead = asyncHandler(async (req: any, res: Response) => {
  await svc.markAllRead(req.user.sub);
  return ok(res, { success: true });
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  await svc.deleteNotification(req.user.sub, req.params.id);
  return ok(res, { deleted: true });
});

export const unreadCount = asyncHandler(async (req: any, res: Response) => {
  const count = await svc.unreadCount(req.user.sub);
  return ok(res, { count });
});