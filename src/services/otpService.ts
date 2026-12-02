import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import OtpToken, { OtpPurpose } from '../models/OtpToken';
import User from '../models/User';
import Admin from '../models/Admin';
import { AppError } from '../utils/AppError';


const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESET_TTL = '10m';

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export const sendOtp = async (email: string, purpose: OtpPurpose) => {
  const normalized = email.toLowerCase().trim();

  const user =
    (await User.findOne({ email: normalized })) ||
    (await Admin.findOne({ email: normalized } as any));

  if (!user) {
    // Security: email enumeration ঠেকাতে silent success
    return { sent: true };
  }

  // Rate limit 60 sec
  const recent = await OtpToken.findOne({
    email: normalized,
    purpose,
    createdAt: { $gt: new Date(Date.now() - 60_000) },
  });
  if (recent) {
    throw new AppError('Please wait 60 seconds before requesting another code', 429);
  }

  const code = generateOtp();
  const codeHash = await bcrypt.hash(code, 10);

  await OtpToken.create({
    email: normalized,
    codeHash,
    purpose,
    attempts: 0,
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });



  return { sent: true };
};

export const verifyOtp = async (
  email: string,
  code: string,
  purpose: OtpPurpose,
) => {
  const normalized = email.toLowerCase().trim();

  const record = await OtpToken.findOne({
    email: normalized,
    purpose,
    consumedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  })
    .select('+codeHash')
    .sort({ createdAt: -1 });

  if (!record) throw new AppError('Code expired or not found', 400);

  if ((record.attempts || 0) >= MAX_ATTEMPTS) {
    throw new AppError('Too many attempts. Request a new code.', 429);
  }

  const ok = await bcrypt.compare(code, record.codeHash);
  if (!ok) {
    record.attempts = (record.attempts || 0) + 1;
    await record.save();
    throw new AppError('Invalid code', 401);
  }

  record.consumedAt = new Date();
  await record.save();

  const resetToken = jwt.sign(
    { email: normalized, purpose, otpVerified: true },
    env.JWT_ACCESS_SECRET,
    { expiresIn: RESET_TTL } as jwt.SignOptions,
  );

  return { resetToken };
};

export const assertResetToken = (token: string, purpose: OtpPurpose): string => {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as any;
    if (payload.purpose !== purpose || !payload.otpVerified) {
      throw new AppError('Invalid reset token', 401);
    }
    return payload.email as string;
  } catch (e: any) {
    if (e instanceof AppError) throw e;
    throw new AppError('Invalid or expired reset token', 401);
  }
};