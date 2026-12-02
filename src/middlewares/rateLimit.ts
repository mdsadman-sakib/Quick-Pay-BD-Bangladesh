import rateLimit from 'express-rate-limit';
export const globalLimiter = rateLimit({ windowMs: 60_000, max: 180 });
export const authLimiter   = rateLimit({ windowMs: 15 * 60_000, max: 20, message: 'Too many auth attempts' });
export const moneyLimiter  = rateLimit({ windowMs: 60_000, max: 15 });