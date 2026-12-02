import { z } from 'zod';
export const orderSchema = z.object({
  body: z.object({
    items: z.array(z.object({ productId: z.string().min(10), qty: z.number().int().positive() })).min(1),
    pin: z.string().regex(/^\d{4}$/),
  }),
});