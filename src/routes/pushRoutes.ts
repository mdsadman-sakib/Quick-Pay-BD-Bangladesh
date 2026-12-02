import { Router } from 'express';
import * as ctrl from '../controllers/pushController';
import { protect, adminOnly } from '../middlewares/auth';

const r = Router();

// ═══════════════════════════════════════════════════════════
// 🔓 PUBLIC — auth ছাড়া
// ═══════════════════════════════════════════════════════════
r.get('/vapid-public-key', ctrl.getVapidKey);   // ✅ নতুন নাম
r.get('/vapid-key', ctrl.getVapidKey);           // ✅ backward compat

// ═══════════════════════════════════════════════════════════
// 👑 ADMIN — adminOnly
// ═══════════════════════════════════════════════════════════
r.post('/subscribe', protect, adminOnly, ctrl.subscribe);

// ═══════════════════════════════════════════════════════════
// 👤 USER — userOnly (protect + implicit user check)
// ═══════════════════════════════════════════════════════════
r.post('/user/subscribe', protect, ctrl.subscribe);
r.post('/unsubscribe', protect, ctrl.unsubscribe);
r.delete('/subscribe', protect, ctrl.unsubscribe);   // backward compat

export default r;