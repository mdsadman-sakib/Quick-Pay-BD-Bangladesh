// src/routes/adminNotificationRoutes.ts
import { Router } from 'express';
import * as ctrl from '../controllers/adminNotificationController';
import { protect, adminOnly } from '../middlewares/auth';   // 👈 auth.ts থেকেই

const r = Router();
r.use(protect, adminOnly);

r.get('/', ctrl.list);
r.get('/unread-count', ctrl.unreadCount);
r.put('/:id/read', ctrl.markRead);
r.put('/read-all', ctrl.markAllRead);
r.delete('/:id', ctrl.remove);

export default r;