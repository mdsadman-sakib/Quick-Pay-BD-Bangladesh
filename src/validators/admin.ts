import { z } from 'zod';

export const updateStatusSchema = z.object({
  body: z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'BLOCKED', 'PENDING']) }),
});

export const adjustWalletSchema = z.object({
  body: z.object({
    userId: z.string().min(10),
    direction: z.enum(['CREDIT', 'DEBIT']),
    amount: z.number().int().positive(),
    reason: z.string().min(5),
    transactionRef: z.string().min(3, 'Transaction reference required'),
  }),
});

export const limitUpsertSchema = z.object({
  body: z.object({
    scope: z.enum(['GLOBAL', 'USER', 'SERVICE', 'ACCOUNT']),
    userId: z.string().optional(),
    service: z.string().optional(),
    limits: z.object({
      addMoneyMin: z.number().int().nonnegative().optional(),
      addMoneyMax: z.number().int().nonnegative().optional(),
      sendMoneyMin: z.number().int().nonnegative().optional(),
      sendMoneyMax: z.number().int().nonnegative().optional(),
      rechargeMin: z.number().int().nonnegative().optional(),
      rechargeMax: z.number().int().nonnegative().optional(),
      dailyLimit: z.number().int().nonnegative().optional(),
      monthlyLimit: z.number().int().nonnegative().optional(),
      dailyCount: z.number().int().nonnegative().optional(),
      monthlyCount: z.number().int().nonnegative().optional(),
    }),
  }),
});

export const commissionUpsertSchema = z.object({
  body: z.object({
    service: z.string(),
    userSpecific: z.string().optional(),
    type: z.enum(['FIXED', 'PERCENTAGE', 'PER_THOUSAND']),
    value: z.number().nonnegative(),
    feeType: z.enum(['FIXED', 'PERCENTAGE', 'PER_THOUSAND']),
    feeValue: z.number().nonnegative(),
    enabled: z.boolean().optional(),
  }),
});

export const rateUpsertSchema = z.object({
  body: z.object({
    currency: z.string().min(2),
    buyRate: z.number().positive(),
    sellRate: z.number().positive(),
    enabled: z.boolean().optional(),
  }),
});

export const noticeSchema = z.object({
  body: z.object({
    title: z.string().min(2),
    body: z.string().min(2),
    imageUrl: z.string().url().optional(),
    published: z.boolean().optional(),
    expiresAt: z.string().datetime().optional(),
  }),
});

export const bannerSchema = z.object({
  body: z.object({
    title: z.string().min(2),
    imageUrl: z.string().url(),
    linkUrl: z.string().optional(),
    order: z.number().optional(),
    popup: z.boolean().optional(),
    enabled: z.boolean().optional(),
  }),
});