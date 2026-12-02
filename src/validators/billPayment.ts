
import { z } from 'zod';
import { BILL_CATEGORIES } from '../config/constants';

export const billPaymentSchema = z.object({
  body: z.object({
    category: z.enum(BILL_CATEGORIES),
    accountNumber: z.string().min(3),
    amount: z.number().int().positive(),
    pin: z.string().regex(/^\d{4}$/),
  }),
});