import { Router } from 'express';
import { protect, adminOnly } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { z } from 'zod';
import * as ctrl from '../controllers/exchangeRateController';

const r = Router();

// ═════════════════════════════════════════════════════════
// 🔓 PUBLIC
// ═════════════════════════════════════════════════════════
r.get('/', ctrl.list);
r.get('/notices', ctrl.publicNotices);

// ═════════════════════════════════════════════════════════
// 👑 ADMIN — Notices (⚠️ /admin/:id এর আগে রাখতে হবে)
// ═════════════════════════════════════════════════════════
r.get('/admin/notices', protect, adminOnly, ctrl.adminNotices);
r.put('/admin/notices/bulk', protect, adminOnly, ctrl.bulkNotices);

// ═════════════════════════════════════════════════════════
// 👑 ADMIN — Rates
// ═════════════════════════════════════════════════════════
r.get('/admin', protect, adminOnly, ctrl.listAll);

const upsertSchema = z.object({
  body: z.object({
    currency: z.string().min(2).max(6),
    country: z.string().max(80).optional(),
    flag: z.string().min(1).max(8).optional(),
    buy: z.number().nonnegative(),
    sell: z.number().nonnegative(),
    enabled: z.boolean().optional(),
    order: z.number().optional(),
  }),
});

r.put('/admin', protect, adminOnly, validate(upsertSchema), ctrl.upsert);
r.put('/admin/bulk', protect, adminOnly, ctrl.bulk);
r.patch('/admin/:id/toggle', protect, adminOnly, ctrl.toggle);
r.delete('/admin/:id', protect, adminOnly, ctrl.remove);

export default r;