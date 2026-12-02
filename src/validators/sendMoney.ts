import { z } from 'zod';
export const sendMoneySchema = z.object({
  body: z.object({
    receiver: z.string().min(3),
    amount: z.number().int().positive(),
    pin: z.string().regex(/^\d{4}$/),
  }),
});