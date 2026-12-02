import { z } from 'zod';
export const createTicketSchema = z.object({
  body: z.object({
    subject: z.string().min(3),
    category: z.string().min(2),
    priority: z.enum(['LOW','NORMAL','HIGH','URGENT']).optional(),
    message: z.string().min(3),
    transactionRef: z.string().optional(),
  }),
});
export const messageSchema = z.object({
  body: z.object({ body: z.string().min(1) }),
});