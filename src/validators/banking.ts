import { z } from 'zod';
export const bankingSchema = z.object({
  body: z.object({
    bankName: z.string().min(2),
    accountNumber: z.string().min(4),
    accountName: z.string().min(2),
    amount: z.number().int().positive(),
    pin: z.string().regex(/^\d{4}$/),
  }),
});