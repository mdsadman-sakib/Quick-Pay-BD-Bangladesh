import { z } from 'zod';
export const akashBillSchema = z.object({
  body: z.object({
    customerId: z.string().min(2),
    packageName: z.string().min(2),
    amount: z.number().int().positive(),
    pin: z.string().regex(/^\d{4}$/),
  }),
});