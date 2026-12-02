import mongoose from 'mongoose';
import ExchangeRate, { IExchangeRate } from '../models/ExchangeRate';
import Notice, { INotice } from '../models/Notice';
import { AppError } from '../utils/AppError';

// ✅ mongoose-এর ভেতরের mongodb type ব্যবহার করো — এতে version conflict হবে না
type BulkOp = mongoose.mongo.AnyBulkWriteOperation<any>;

// ═══════════════════════════════════════════════
// RATES SERVICE
// ═══════════════════════════════════════════════
export const listRates = async (): Promise<IExchangeRate[]> =>
  ExchangeRate.find({ enabled: true }).sort({ order: 1, currency: 1 });

export const allRates = async (): Promise<IExchangeRate[]> =>
  ExchangeRate.find().sort({ order: 1, currency: 1 });

const toObjectId = (id?: string): mongoose.Types.ObjectId | undefined => {
  if (!id) return undefined;
  if (!mongoose.Types.ObjectId.isValid(id)) return undefined;
  return new mongoose.Types.ObjectId(id);
};

export const upsertRate = async (input: {
  currency: string;
  country?: string;
  flag?: string;
  buy: number;
  sell: number;
  enabled?: boolean;
  order?: number;
  userId?: string;
}) => {
  if (!input.currency) throw new AppError('Currency required', 400);
  if (input.buy > input.sell)
    throw new AppError('Buy rate cannot exceed sell rate', 400);

  const currency = input.currency.toUpperCase().trim();
  const updatedBy = toObjectId(input.userId);

  return ExchangeRate.findOneAndUpdate(
    { currency },
    {
      $set: {
        country: input.country ?? '',
        flag: input.flag ?? '🌍',
        buy: Number(input.buy) || 0,
        sell: Number(input.sell) || 0,
        enabled: input.enabled ?? true,
        order: input.order ?? 0,
        ...(updatedBy ? { updatedBy } : {}),
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
};

export const bulkUpsert = async (rates: any[], userId?: string) => {
  if (!Array.isArray(rates)) throw new AppError('rates must be array', 400);
  const updatedBy = toObjectId(userId);

  const ops: BulkOp[] = rates
    .filter((r) => r && r.currency && String(r.currency).trim().length >= 2)
    .map((r) => {
      const currency = String(r.currency).toUpperCase().trim();
      const setDoc: Record<string, any> = {
        country: r.country ?? '',
        flag: r.flag || '🌍',
        buy: Number(r.buy) || 0,
        sell: Number(r.sell) || 0,
        enabled: r.enabled ?? true,
        order: r.order ?? 0,
      };
      if (updatedBy) setDoc.updatedBy = updatedBy;
      return {
        updateOne: {
          filter: { currency },
          update: { $set: setDoc },
          upsert: true,
        },
      };
    });

  if (ops.length) await ExchangeRate.bulkWrite(ops as any);
  return { updated: ops.length };
};

export const toggleRate = async (id: string, enabled: boolean) => {
  const r = await ExchangeRate.findByIdAndUpdate(id, { enabled }, { new: true });
  if (!r) throw new AppError('Rate not found', 404);
  return r;
};

export const removeRate = async (id: string) => {
  const row = await ExchangeRate.findByIdAndDelete(id);
  if (!row) throw new AppError('Currency not found', 404);
  return row;
};

// ═══════════════════════════════════════════════
// NOTICE SERVICE
// ═══════════════════════════════════════════════
const DEFAULT_NOTICES = [
  { key: 'header_title', label: 'Header Title', group: 'header', text: 'official notice 🔔 Quickpay BD money transfer official এজেন্ট', order: 1 },
  { key: 'header_subtitle', label: 'Header Subtitle', group: 'header', text: 'Money Transfer & Exchange', order: 2 },
  { key: 'salam_text', label: 'Salam Text', group: 'body', text: 'আসসালামু আলাইকুম 🤲', order: 1 },
  { key: 'rate_title', label: 'Rate Section Title', group: 'rate', text: 'আজকের এক্সচেঞ্জ রেট', order: 1 },
  { key: 'date_range', label: 'Date Range (মেয়াদ)', group: 'rate', text: '১/৯/২৬ থেকে ৩০/৯/২ পর্যন্ত মেয়াদ', order: 2 },
  { key: 'commission_title', label: 'Commission Title', group: 'commission', text: 'কমিশন প্যাকেজ', order: 1 },
  { key: 'maldives_text', label: 'Maldives Cashback', group: 'commission', text: 'মালদ্বীপ ২০০০ রুপিয়া ১০০ রুপিয়া ক্যাশব্যাক', order: 2 },
  { key: 'malaysia_500', label: 'MY/QA/SA - ৫০০', group: 'commission', text: '৫০০ রিংগিত বা ৫০০ রিয়াল প্যাকেজ অ্যাড মানি করলে ১০০ রিংগিত বা রিয়াল ক্যাশব্যাক', order: 3 },
  { key: 'malaysia_1000', label: 'MY/QA/SA - ১০০০-১৫০০', group: 'commission', text: '১০০০ থেকে ১৫০০ অ্যাড মানি করলে ১৫০ রিংগিত বা রিয়াল ক্যাশব্যাক', order: 4 },
  { key: 'malaysia_2000', label: 'MY/QA/SA - ২০০০', group: 'commission', text: 'এবং ২০০০ অ্যাড মানি করলে ২০০ রিংগিত বা রিয়াল ক্যাশব্যাক পাবেন 🔄', order: 5 },
  { key: 'recharge_msg', label: 'Recharge Message', group: 'recharge', text: 'প্রিয় গ্রাহক বৃন্দ আমাদের সকল রিচার্জ সার্ভিস চালু রয়েছে দিন রাত ২৪ ঘন্টা! 👍', order: 1 },
  { key: 'recharge_seconds', label: 'Recharge Time (2-10 sec)', group: 'recharge', text: 'মাত্র ২-১০ সেকেন্ডে রিচার্জ করুন দেশের যেকোনো প্রান্ত থেকে!', order: 2 },
  { key: 'commission_reminder', label: 'Commission Reminder', group: 'recharge', text: 'সাথে আকর্ষনীয় কমিশন তো রয়েছেই! 🟢', order: 3 },
];

export const ensureSeeded = async () => {
  const count = await Notice.countDocuments();
  if (count === 0) {
    await Notice.insertMany(DEFAULT_NOTICES);
  }
};

export const publicNotices = async (): Promise<Record<string, string>> => {
  await ensureSeeded();
  const rows = await Notice.find({ enabled: true })
    .sort({ group: 1, order: 1 })
    .lean<Array<{ key: string; text: string }>>();

  return rows.reduce<Record<string, string>>((acc, n) => {
    if (n.key && n.text) acc[n.key] = n.text;
    return acc;
  }, {});
};

export const allNotices = async (): Promise<INotice[]> => {
  await ensureSeeded();
  return Notice.find().sort({ group: 1, order: 1 });
};

export const bulkUpsertNotices = async (notices: any[], userId?: string) => {
  if (!Array.isArray(notices)) throw new AppError('notices must be array', 400);
  const updatedBy = toObjectId(userId);

  const ops: BulkOp[] = notices
    .filter((n) => n && n.key)
    .map((n) => {
      const setDoc: Record<string, any> = {
        text: String(n.text ?? ''),
        enabled: n.enabled ?? true,
      };
      if (n.label) setDoc.label = n.label;
      if (n.group) setDoc.group = n.group;
      if (n.order !== undefined) setDoc.order = n.order;
      if (updatedBy) setDoc.updatedBy = updatedBy;

      return {
        updateOne: {
          filter: { key: String(n.key) },
          update: { $set: setDoc },
          upsert: true,
        },
      };
    });

  if (ops.length) await Notice.bulkWrite(ops as any);
  return { updated: ops.length };
};