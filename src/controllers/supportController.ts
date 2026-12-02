import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import SupportSettings from '../models/SupportSettings';

export const getSupportSettings = asyncHandler(async (_req: Request, res: Response) => {
  let settings = await SupportSettings.findOne();
  if (!settings) {
    settings = await SupportSettings.create({
      whatsapp: '+8801700000000',
      phone: '+8801700000000',
      email: 'support@quickpaybd.com',
      telegram: '@quickpaybd',
    });
  }
  return ok(res, settings);
});

export const updateSupportSettings = asyncHandler(async (req: any, res: Response) => {
  const { whatsapp, phone, email, telegram } = req.body;
  let settings = await SupportSettings.findOne();
  if (!settings) {
    settings = await SupportSettings.create({
      whatsapp, phone, email, telegram,
      updatedBy: req.user.sub,
    });
  } else {
    if (typeof whatsapp === 'string') settings.whatsapp = whatsapp;
    if (typeof phone === 'string') settings.phone = phone;
    if (typeof email === 'string') settings.email = email;
    if (typeof telegram === 'string') settings.telegram = telegram;
    settings.updatedBy = req.user.sub;
    await settings.save();
  }
  return ok(res, settings, 'Support settings updated');
});