import { Request, Response } from 'express';
import * as bannerService from './../services/bannerservice';   // 👈 FIX

/* ── PUBLIC ── */
export const getPublicBanners = async (_req: Request, res: Response) => {
  try {
    const data = await bannerService.getPublicBanners();
    res.json({ success: true, data });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
};

/* ── PUBLIC — active offers ── */
export const getActiveOffers = async (_req: Request, res: Response) => {
  try {
    const data = await bannerService.getActiveOffers();
    res.json({ success: true, data });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
};
/* ── ADMIN ── */
export const getAllBanners = async (_req: Request, res: Response) => {
  try {
    const data = await bannerService.getAllBanners();
    res.json({ success: true, data });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
};

export const getBannerById = async (req: Request, res: Response) => {
  try {
    const data = await bannerService.getBannerById(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
};

export const createBanner = async (req: Request, res: Response) => {
  try {
    const data = await bannerService.createBanner(req.body);
    res.status(201).json({ success: true, data });
  } catch (e: any) {
    res.status(400).json({ success: false, message: e.message });
  }
};

export const updateBanner = async (req: Request, res: Response) => {
  try {
    const data = await bannerService.updateBanner(req.params.id, req.body);
    if (!data) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data });
  } catch (e: any) {
    res.status(400).json({ success: false, message: e.message });
  }
};

export const deleteBanner = async (req: Request, res: Response) => {
  try {
    const data = await bannerService.deleteBanner(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, message: 'Deleted' });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
};

export const reorderBanners = async (req: Request, res: Response) => {
  try {
    await bannerService.reorderBanners(req.body.orders);
    res.json({ success: true, message: 'Reordered' });
  } catch (e: any) {
    res.status(400).json({ success: false, message: e.message });
  }
};