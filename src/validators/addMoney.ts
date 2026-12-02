import { z } from 'zod';

export const addMoneySchema = z.object({
  body: z.object({
    amount: z.number().int().positive(),
    paymentMethod: z.string().min(2),
    // ✅ Number optional kora hoyeche
    senderNumber: z.string().optional().default('N/A'), 
    transactionRef: z.string().min(3),
    proofUrl: z.string().url().optional(),
    pin: z.string().regex(/^\d{4}$/),
  }),
});

export const rejectSchema = z.object({
  body: z.object({ reason: z.string().min(3) }),
});