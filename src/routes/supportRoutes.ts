import { Router } from 'express';
import * as supportCtrl from '../controllers/supportController';
import { protect, adminOnly } from '../middlewares/auth';

const router = Router();

// Public — Support page
router.get('/settings', supportCtrl.getSupportSettings);

// Admin — Dashboard edit
router.put('/settings', protect, adminOnly, supportCtrl.updateSupportSettings);

export default router;