import TransactionLimit from '../models/TransactionLimit';
import Transaction from '../models/Transaction';
import { AppError } from '../utils/AppError';

export const resolveLimits = async (service: string, userId?: string) => {
  const user = userId ? await TransactionLimit.findOne({ scope: 'USER', userId, service }) : null;
  if (user) return user.limits;
  const svc = await TransactionLimit.findOne({ scope: 'SERVICE', service });
  if (svc) return svc.limits;
  const global = await TransactionLimit.findOne({ scope: 'GLOBAL' });
  return global?.limits || {};
};

export const assertWithinLimits = async (params: {
  service: 'ADD_MONEY' | 'SEND_MONEY' | 'RECHARGE';
  userId: string;
  amount: number;
}) => {
  const limits: any = await resolveLimits(params.service, params.userId);
  const prefix = params.service === 'ADD_MONEY' ? 'addMoney'
               : params.service === 'SEND_MONEY' ? 'sendMoney' : 'recharge';
  const min = limits[`${prefix}Min`] ?? 0;
  const max = limits[`${prefix}Max`] ?? 0;

  if (min && params.amount < min) throw new AppError(`Minimum amount is ${min / 100}৳`, 400);
  if (max && params.amount > max) throw new AppError(`Maximum amount is ${max / 100}৳`, 400);

  if (limits.dailyLimit) {
    const since = new Date(); since.setHours(0, 0, 0, 0);
    const [row] = await Transaction.aggregate([
      { $match: { senderId: { $exists: true }, createdAt: { $gte: since },
                  status: { $in: ['COMPLETED','PENDING','PROCESSING'] }, type: params.service } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]);
    const r = row || { total: 0, count: 0 };
    if (r.total + params.amount > limits.dailyLimit) throw new AppError('Daily transaction limit exceeded', 429);
    if (limits.dailyCount && r.count + 1 > limits.dailyCount) throw new AppError('Daily transaction count exceeded', 429);
  }
  if (limits.monthlyLimit) {
    const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0);
    const [row] = await Transaction.aggregate([
      { $match: { createdAt: { $gte: since },
                  status: { $in: ['COMPLETED','PENDING','PROCESSING'] }, type: params.service } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]);
    const r = row || { total: 0, count: 0 };
    if (r.total + params.amount > limits.monthlyLimit) throw new AppError('Monthly transaction limit exceeded', 429);
    if (limits.monthlyCount && r.count + 1 > limits.monthlyCount) throw new AppError('Monthly transaction count exceeded', 429);
  }
};