import mongoose from 'mongoose';
import Service from '../models/Service';
import { AppError } from '../utils/AppError';
import { ServiceKey, SERVICES } from '../config/constants';



/**
 * List all services (admin dashboard).
 */
export const listServices = async () => {
  return Service.find().sort({ key: 1 });
};

/**
 * List only enabled services (mobile app uses this to know what's available).
 */
export const listEnabledServices = async () => {
  return Service.find({ enabled: true }).sort({ key: 1 });
};

/**
 * Get a single service by key.
 */
export const getService = async (key: string) => {
  const svc = await Service.findOne({ key });
  if (!svc) throw new AppError('Service not found', 404);
  return svc;
};

/**
 * Enable/disable a service. Admin-only (enforced at route level).
 */
export const setServiceEnabled = async (key: string, enabled: boolean) => {
  if (!SERVICES.includes(key as ServiceKey)) {
    throw new AppError(`Unknown service key: ${key}`, 400);
  }
  const svc = await Service.findOneAndUpdate(
    { key },
    { $set: { enabled } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return svc;
};

/**
 * Update service config (payment method toggles, per-operator settings, etc).
 */
export const updateServiceConfig = async (key: string, config: Record<string, any>) => {
  const svc = await Service.findOneAndUpdate(
    { key },
    { $set: { config } },
    { new: true },
  );
  if (!svc) throw new AppError('Service not found', 404);
  return svc;
};

/**
 * Guard used by EVERY service handler before performing financial work.
 * If the service is missing entirely, we treat it as DISABLED (fail-closed).
 */
export const assertServiceEnabled = async (key: string) => {
  const svc = await Service.findOne({ key });
  if (!svc) {
    throw new AppError(`Service ${key} is not configured`, 403);
  }
  if (!svc.enabled) {
    throw new AppError(`Service ${key} is currently disabled`, 403);
  }
};

/**
 * Bulk toggle for multiple services (admin convenience).
 * Example: turn off all mobile banking operators at once.
 */
export const bulkToggle = async (keys: string[], enabled: boolean) => {
  const invalid = keys.filter(k => !SERVICES.includes(k as ServiceKey));
  if (invalid.length) throw new AppError(`Unknown service keys: ${invalid.join(', ')}`, 400);

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    await Service.updateMany(
      { key: { $in: keys } },
      { $set: { enabled } },
      { session },
    );
    await session.commitTransaction();
    return { updated: keys.length, enabled };
  } catch (e) {
    await session.abortTransaction();
    throw e;
  } finally {
    session.endSession();
  }
};
export const createService = async (data: { key: string, name: string }) => {
  const exists = await Service.findOne({ key: data.key });
  if (exists) throw new AppError('Service with this key already exists', 409);
  return Service.create({ ...data, enabled: true });
};
export const deleteService = async (id: string) => {
  const svc = await Service.findByIdAndDelete(id);
  if (!svc) throw new AppError('Service not found', 404);
  return svc;
};