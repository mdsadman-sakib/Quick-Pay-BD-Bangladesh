
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import * as giftBoxService from '../services/giftBoxService';
import { GiftBox } from '../models/GiftBox';

// ─────────────────────────────────
// USER: GET MY GIFT BOX
// ─────────────────────────────────
export const getMyGiftBox = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.sub;
    const box = await giftBoxService.getActiveGiftBox(userId);

    return res.json({
      success: true,
      data: box || null,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// USER: CLAIM GIFT BOX
// ─────────────────────────────────
export const claimMyGiftBox = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.sub;
    const { giftBoxId } = req.body;

    const result = await giftBoxService.claimGiftBox(
      userId,
      giftBoxId,
    );

    return res.json({
      success: true,
      data: result,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// USER: GET MY REWARD POINTS
// ─────────────────────────────────
export const getMyRewardPoints = async (
  req: Request,
  res: Response,
) => {
  try {
    const userId = (req as any).user.sub;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid user authentication',
      });
    }

    const data = await giftBoxService.getRewardPoints(userId);

    return res.status(200).json({
      success: true,
      data: {
        rewardPoints: data.rewardPoints,
      },
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: CREATE GIFT BOX
// ─────────────────────────────────
export const adminCreateGiftBox = async (
  req: Request,
  res: Response,
) => {
  try {
    const adminId = (req as any).user.sub;

    const box = await giftBoxService.createGiftBox({
      ...req.body,
      createdBy: adminId,
    });

    return res.status(201).json({
      success: true,
      data: box,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: SET REWARD POINTS
// ─────────────────────────────────
export const adminSetRewardPoints = async (
  req: Request,
  res: Response,
) => {
  try {
    const { userId, points } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID',
      });
    }

    const value = Number(points);

    if (!Number.isSafeInteger(value) || value < 0) {
      return res.status(400).json({
        success: false,
        message: 'Points must be a non-negative integer',
      });
    }

    const data = await giftBoxService.setRewardPoints(
      userId,
      value,
    );

    return res.json({
      success: true,
      data,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: ADJUST REWARD POINTS
// ─────────────────────────────────
export const adminAdjustRewardPoints = async (
  req: Request,
  res: Response,
) => {
  try {
    const { userId, delta } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID',
      });
    }

    const value = Number(delta);

    if (!Number.isSafeInteger(value)) {
      return res.status(400).json({
        success: false,
        message: 'Adjustment must be a valid integer',
      });
    }

    const data = await giftBoxService.adjustRewardPoints(
      userId,
      value,
    );

    return res.json({
      success: true,
      data,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: LIST GIFT BOXES
// ─────────────────────────────────
export const adminListGiftBoxes = async (
  req: Request,
  res: Response,
) => {
  try {
    const { userId, status } = req.query;
    const filter: any = {};

    if (userId) filter.userId = userId;
    if (status) filter.status = status;

    const boxes = await GiftBox.find(filter)
      .populate('userId', 'fullName phone userId')
      .sort({ createdAt: -1 })
      .limit(200);

    return res.json({
      success: true,
      data: boxes,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: APPROVE
// ─────────────────────────────────
export const adminApproveGiftBox = async (
  req: Request,
  res: Response,
) => {
  try {
    const adminId = (req as any).user.sub;
    const { id } = req.params;

    const result = await giftBoxService.approveGiftBoxClaim(
      id,
      adminId,
    );

    return res.json({
      success: true,
      data: result,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: REJECT
// ─────────────────────────────────
export const adminRejectGiftBox = async (
  req: Request,
  res: Response,
) => {
  try {
    const adminId = (req as any).user.sub;
    const { id } = req.params;
    const { reason } = req.body;

    const result = await giftBoxService.rejectGiftBoxClaim(
      id,
      adminId,
      reason,
    );

    return res.json({
      success: true,
      data: result,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: DELETE SINGLE
// ─────────────────────────────────
export const adminDeleteGiftBox = async (
  req: Request,
  res: Response,
) => {
  try {
    const adminId = (req as any).user.sub;
    const { id } = req.params;

    const result = await giftBoxService.deleteGiftBox(
      id,
      adminId,
    );

    return res.json({
      success: true,
      data: result,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};

// ─────────────────────────────────
// ADMIN: DELETE HISTORY
// ─────────────────────────────────
export const adminDeleteGiftBoxHistory = async (
  req: Request,
  res: Response,
) => {
  try {
    const adminId = (req as any).user.sub;
    const { userId } = req.query;

    const result = await giftBoxService.deleteGiftBoxHistory(
      userId as string,
      adminId,
    );

    return res.json({
      success: true,
      data: result,
    });
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      message: e.message,
    });
  }
};
