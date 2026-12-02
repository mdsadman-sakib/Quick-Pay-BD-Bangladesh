import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/exchangeRateService';

// Public — Rates
export const list = asyncHandler(async (_req, res: Response) => {
  const rows = await svc.listRates();
  return ok(
    res,
    rows.map((r) => ({
      currency: r.currency,
      country: r.country,
      flag: r.flag,
      buy: r.buy,
      sell: r.sell,
    })),
  );
});

// Public — Notices
export const publicNotices = asyncHandler(async (_req, res: Response) => {
  const data = await svc.publicNotices();
  return ok(res, data);
});

// Admin — Rates
export const listAll = asyncHandler(async (_req, res: Response) => {
  const rows = await svc.allRates();
  return ok(res, rows);
});

export const upsert = asyncHandler(async (req: any, res: Response) => {
  const row = await svc.upsertRate({ ...req.body, userId: req.user?.sub });
  return ok(res, row, 'Rate saved');
});

export const bulk = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.bulkUpsert(req.body.rates, req.user?.sub);
  return ok(res, result, 'Bulk rates updated');
});

export const toggle = asyncHandler(async (req: any, res: Response) => {
  const row = await svc.toggleRate(req.params.id, req.body.enabled);
  return ok(res, row, 'Rate updated');
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  await svc.removeRate(req.params.id);
  return ok(res, { deleted: true }, 'Currency deleted');
});

// Admin — Notices
export const adminNotices = asyncHandler(async (_req, res: Response) => {
  const rows = await svc.allNotices();
  return ok(res, rows);
});

export const bulkNotices = asyncHandler(async (req: any, res: Response) => {
  const result = await svc.bulkUpsertNotices(req.body.notices, req.user?.sub);
  return ok(res, result, 'Notices updated');
});