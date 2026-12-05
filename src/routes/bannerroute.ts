import { Router } from 'express';
import * as bannerController from './../controllers/bannercontroller';
import { protect, adminOnly, checkAccountStatus } from '../middlewares/auth';

const router = Router();

/* ─────────── PUBLIC ─────────── */
router.get('/', bannerController.getPublicBanners);

// 👇 NEW: শুধু active exchange offers
router.get('/offers', bannerController.getActiveOffers);

/* ─────────── ADMIN ─────────── */
router.get('/admin', protect, adminOnly, checkAccountStatus, bannerController.getAllBanners);
router.post('/admin', protect, adminOnly, checkAccountStatus, bannerController.createBanner);
router.put('/admin/reorder', protect, adminOnly, checkAccountStatus, bannerController.reorderBanners);
router.get('/admin/:id', protect, adminOnly, checkAccountStatus, bannerController.getBannerById);
router.put('/admin/:id', protect, adminOnly, checkAccountStatus, bannerController.updateBanner);
router.delete('/admin/:id', protect, adminOnly, checkAccountStatus, bannerController.deleteBanner);

export default router;