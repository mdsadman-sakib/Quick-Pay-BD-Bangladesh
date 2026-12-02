// 📁 src/validators/drivePack.ts
import { z } from 'zod';

export const drivePackSchema = z.object({
  body: z.object({
    packageId: z.string().min(1),           // ✅ min(10) → min(1)
    mobile: z.string().regex(/^01\d{9}$/),  // ✅ 11 digits
    pin: z.string().regex(/^\d{4}$/),       // ✅ 4 digits
    amount: z.number().positive().optional(), // ✅ Optional
    operator: z.string().optional(),         // ✅ Optional
    operatorName: z.string().optional(),     // ✅ Optional
    packageName: z.string().optional(),      // ✅ Optional
  }),
});