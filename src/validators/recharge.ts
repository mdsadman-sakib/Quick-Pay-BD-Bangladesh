// 📁 src/validators/recharge.ts
import { z } from 'zod';
import { MOBILE_OPERATORS } from '../config/constants';

export const rechargeSchema = z.object({
  body: z.object({
    operator: z.enum(MOBILE_OPERATORS),
    mobile: z.string().regex(/^01\d{9}$/, 'Invalid mobile number'),
    type: z.enum(['PREPAID', 'POSTPAID']).optional().default('PREPAID'),
    amount: z.number().int().positive().optional(),
    packageId: z.string().optional(),
    pin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
  }).refine(
    (data) => data.amount || data.packageId,
    { message: 'Either amount or packageId is required' }
  ),
});