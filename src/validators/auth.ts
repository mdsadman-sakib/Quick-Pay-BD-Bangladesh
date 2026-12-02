import { z } from 'zod';

// ✅ যেকোনো দেশের নম্বর accept করবে — কোনো country code restriction নেই
// - optional '+' দিয়ে শুরু হতে পারে
// - 6 থেকে 15 ডিজিট
// - শুধু ডিজিট থাকতে হবে
const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^\+?\d{6,15}$/,
    'সঠিক ফোন নম্বর দিন (দেশের কোড সহ, যেমন +8801700000000)',
  );

export const DIVISIONS = [
  'Dhaka', 'Chattogram', 'Rajshahi', 'Khulna',
  'Barishal', 'Sylhet', 'Rangpur', 'Mymensingh',
] as const;

export const registerSchema = z.object({
  body: z.object({
    fullName: z.string().min(2, 'পুরো নাম কমপক্ষে ২ অক্ষরের হতে হবে'),
    division: z.enum(DIVISIONS, { message: 'অনুগ্রহ করে সঠিক বিভাগ নির্বাচন করুন' }),
    phone: phoneSchema,
    password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'),
    transactionPin: z
      .union([z.string(), z.number()])
      .transform((v) => String(v))
      .pipe(z.string().regex(/^\d{4}$/, 'পিন অবশ্যই ৪ সংখ্যার হতে হবে')),
    location: z
      .object({
        lat: z.number(),
        lng: z.number(),
        accuracy: z.number().optional(),
      })
      .optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    phone: phoneSchema,
    password: z.string().min(1, 'পাসওয়ার্ড দিন'),
    location: z.any().optional(),
  }),
});

export const refreshSchema = z.object({
  body: z.object({ refreshToken: z.string().optional() }),
});

export const createAdminSchema = z.object({
  body: z.object({
    fullName: z.string().min(2, 'পুরো নাম কমপক্ষে ২ অক্ষরের হতে হবে'),
    phone: phoneSchema,
    password: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'),
    role: z.enum(['SUPER_ADMIN', 'ADMIN', 'MODERATOR']).default('ADMIN'),
    division: z.enum(DIVISIONS).optional(),
  }),
});

// ═════════════════════════════════════════════════════════════
// ✅ NEW — Profile Update (email, image, name, division)
// ═════════════════════════════════════════════════════════════
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('সঠিক ইমেইল দিন');

// base64 data URI অথবা http(s) URL — দুটোই accept
const imageSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === '' ||
      /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(v) ||
      /^https?:\/\/.+/i.test(v),
    'সঠিক ইমেজ দিন (base64 data URI অথবা http(s) URL)',
  )
  .refine((v) => v.length <= 2 * 1024 * 1024, 'ইমেজ সাইজ সর্বোচ্চ ~১.৫MB')
  .optional();

export const updateProfileSchema = z.object({
  body: z
    .object({
      fullName: z.string().min(2, 'পুরো নাম কমপক্ষে ২ অক্ষরের হতে হবে').optional(),
      email: emailSchema.optional(),
      division: z.enum(DIVISIONS).optional(),
      profileImage: imageSchema,
    })
    .refine(
      (data) =>
        data.fullName !== undefined ||
        data.email !== undefined ||
        data.division !== undefined ||
        data.profileImage !== undefined,
      { message: 'কমপক্ষে একটি ফিল্ড পাঠাতে হবে' },
    ),
});

// ═════════════════════════════════════════════════════════════
// ✅ NEW — Forgot Password / PIN
// ═════════════════════════════════════════════════════════════
// phoneOrEmail — ফোন অথবা ইমেইল দুটোই accept করে
const phoneOrEmailSchema = z
  .string()
  .trim()
  .min(3, 'ফোন নম্বর অথবা ইমেইল দিন')
  .refine(
    (v) => /^\+?\d{6,15}$/.test(v) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    'সঠিক ফোন নম্বর অথবা ইমেইল দিন',
  );

export const forgotPasswordSchema = z.object({
  body: z.object({
    phoneOrEmail: phoneOrEmailSchema,
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    phoneOrEmail: phoneOrEmailSchema,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Reset code অবশ্যই ৬ সংখ্যার হতে হবে'),
    newPassword: z.string().min(6, 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে'),
  }),
});

export const forgotPinSchema = z.object({
  body: z.object({
    phoneOrEmail: phoneOrEmailSchema,
  }),
});

export const resetPinSchema = z.object({
  body: z.object({
    phoneOrEmail: phoneOrEmailSchema,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Reset code অবশ্যই ৬ সংখ্যার হতে হবে'),
    newPin: z
      .union([z.string(), z.number()])
      .transform((v) => String(v))
      .pipe(z.string().regex(/^\d{4}$/, 'নতুন পিন অবশ্যই ৪ সংখ্যার হতে হবে')),
  }),
});