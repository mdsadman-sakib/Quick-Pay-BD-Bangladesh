import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { fail } from '../utils/response';

export const validate = (schema: ZodSchema) =>
  (req: Request, res: Response, next: NextFunction) => {
    const r = schema.safeParse({ body: req.body, params: req.params, query: req.query });
    if (!r.success) return fail(res, 'Validation failed', 422, r.error.flatten());
    next();
  };