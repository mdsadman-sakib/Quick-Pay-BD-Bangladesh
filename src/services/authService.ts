import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env';
import User from '../models/User';
import Admin from '../models/Admin';
import Wallet from '../models/Wallet';
import DeviceSession from '../models/DeviceSession';
import { AppError } from '../utils/AppError';
import { userId as newUserId, walletId } from '../utils/ids';
import { notify, notifyAdmin } from './notificationService';
import { sendMail, resetCodeEmail } from '../utils/mailer';

// ─────────────────────────────────────────────────────────────
// Location types
// ─────────────────────────────────────────────────────────────
type LocationInput = {
  lat: number;
  lng: number;
  accuracy?: number;
};

type GeoPoint = {
  lat: number;
  lng: number;
  accuracy?: number;
  capturedAt?: Date;
};

const VALID_DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Sylhet',
  'Rangpur',
  'Mymensingh',
];

function buildGeoPoint(loc?: LocationInput | null): GeoPoint | undefined {
  if (!loc) return undefined;
  if (typeof loc.lat !== 'number' || typeof loc.lng !== 'number') return undefined;
  if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) return undefined;
  if (loc.lat < -90 || loc.lat > 90 || loc.lng < -180 || loc.lng > 180) return undefined;
  return {
    lat: loc.lat,
    lng: loc.lng,
    accuracy: typeof loc.accuracy === 'number' ? loc.accuracy : undefined,
    capturedAt: new Date(),
  };
}

function normalizePhone(phone: string): string {
  let cleaned = String(phone || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return '+' + cleaned.slice(1).replace(/\+/g, '');
  }
  cleaned = cleaned.replace(/\+/g, '');
  if (cleaned.startsWith('00')) {
    return '+' + cleaned.slice(2);
  }
  if (cleaned.startsWith('0')) {
    return '+880' + cleaned.slice(1);
  }
  return '+' + cleaned;
}

// ─────────────────────────────────────────────────────────────
// Token helpers
// ─────────────────────────────────────────────────────────────
const signAccess = (sub: string, role: string, actorType: 'USER' | 'ADMIN') =>
  jwt.sign({ sub, role, actorType }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
  } as any);

const issueRefresh = async (
  actorType: 'USER' | 'ADMIN',
  actorId: string,
  meta: { ip?: string; userAgent?: string; device?: string } = {},
) => {
  const raw = crypto.randomBytes(48).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 864e5);

  await DeviceSession.create({
    actorType,
    actorId,
    refreshTokenHash: hash,
    ip: meta.ip,
    userAgent: meta.userAgent,
    device: meta.device,
    expiresAt,
  });

  return { refreshToken: raw, expiresAt };
};

// ─────────────────────────────────────────────────────────────
// Sanitizers
// ─────────────────────────────────────────────────────────────
function sanitizeAdmin(admin: any) {
  const obj = typeof admin?.toObject === 'function' ? admin.toObject() : { ...admin };
  delete obj.passwordHash;
  delete obj.adminPinHash;
  delete obj.passwordResetCode;
  delete obj.passwordResetExpires;
  delete obj.pinResetCode;
  delete obj.pinResetExpires;
  return obj;
}

function sanitizeUser(user: any) {
  const obj = typeof user?.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.passwordHash;
  delete obj.transactionPinHash;
  delete obj.passwordResetCode;
  delete obj.passwordResetExpires;
  delete obj.pinResetCode;
  delete obj.pinResetExpires;
  return obj;
}

// ─────────────────────────────────────────────────────────────
// UNIFIED LOGIN (Admin + User)
// ─────────────────────────────────────────────────────────────
export const unifiedLogin = async (
  phone: string,
  password: string,
  meta: {
    ip?: string;
    userAgent?: string;
    device?: string;
    location?: LocationInput;
  } = {},
) => {
  const normalizedPhone = normalizePhone(phone);

  // 1. Check Admin
  const admin = await Admin.findOne({ phone: normalizedPhone }).select('+passwordHash');
  if (admin) {
    if (admin.status !== 'ACTIVE')
      throw new AppError('আপনার অ্যাডমিন অ্যাকাউন্ট সক্রিয় নয়। সাপোর্টে যোগাযোগ করুন।', 403);

    if (admin.lockedUntil && admin.lockedUntil > new Date())
      throw new AppError('অনেকবার ভুল চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 423);

    const ok = await bcrypt.compare(password, admin.passwordHash);
    if (!ok) {
      admin.loginAttempts = (admin.loginAttempts || 0) + 1;
      if (admin.loginAttempts >= 5) {
        admin.lockedUntil = new Date(Date.now() + 15 * 60_000);
        admin.loginAttempts = 0;
      }
      await admin.save();
      throw new AppError('ফোন নম্বর অথবা পাসওয়ার্ড ভুল', 401);
    }

    admin.loginAttempts = 0;
    admin.lockedUntil = undefined;
    await admin.save();

    const accessToken = signAccess(admin._id.toString(), admin.role, 'ADMIN');
    const refresh = await issueRefresh('ADMIN', admin._id.toString(), {
      ip: meta.ip,
      userAgent: meta.userAgent,
      device: meta.device,
    });

    return {
      role: 'ADMIN',
      actorType: 'ADMIN',
      account: sanitizeAdmin(admin),
      accessToken,
      ...refresh,
    };
  }

  // 2. Check User
  const user = await User.findOne({ phone: normalizedPhone }).select('+passwordHash');
  if (!user) throw new AppError('ফোন নম্বর অথবা পাসওয়ার্ড ভুল', 401);
  if (user.status !== 'ACTIVE')
    throw new AppError('আপনার অ্যাকাউন্ট সক্রিয় নয়। সাপোর্টে যোগাযোগ করুন।', 403);
  if (user.lockedUntil && user.lockedUntil > new Date())
    throw new AppError('অনেকবার ভুল চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 423);

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    user.loginAttempts = (user.loginAttempts || 0) + 1;
    if (user.loginAttempts >= 5) {
      user.lockedUntil = new Date(Date.now() + 15 * 60_000);
      user.loginAttempts = 0;
    }
    await user.save();
    throw new AppError('ফোন নম্বর অথবা পাসওয়ার্ড ভুল', 401);
  }

  user.loginAttempts = 0;
  user.lockedUntil = undefined;
  await user.save();

  const geo = buildGeoPoint(meta.location);
  if (geo) {
    const update: any = { location: geo };
    if (!user.registerLocation) update.registerLocation = geo;
    await User.updateOne({ _id: user._id }, { $set: update });
  }

  const accessToken = signAccess(user._id.toString(), 'USER', 'USER');
  const refresh = await issueRefresh('USER', user._id.toString(), {
    ip: meta.ip,
    userAgent: meta.userAgent,
    device: meta.device,
  });

  const freshAccount = await User.findById(user._id).lean();

  return {
    role: 'USER',
    actorType: 'USER',
    account: freshAccount || sanitizeUser(user),
    accessToken,
    ...refresh,
  };
};

// ─────────────────────────────────────────────────────────────
// REGISTER (Public User)
// ─────────────────────────────────────────────────────────────
export const registerPublicUser = async (data: {
  fullName: string;
  phone: string;
  password: string;
  transactionPin: string;
  division: string;
  location?: LocationInput;
}) => {
  const normalizedPhone = normalizePhone(data.phone);

  if (!data.division || !VALID_DIVISIONS.includes(data.division)) {
    throw new AppError('অনুগ্রহ করে সঠিক বিভাগ নির্বাচন করুন', 400);
  }

  if (!/^\d{4}$/.test(String(data.transactionPin || ''))) {
    throw new AppError('ট্রানজেকশন পিন অবশ্যই ৪ সংখ্যার হতে হবে', 400);
  }

  const adminExists = await Admin.findOne({ phone: normalizedPhone });
  if (adminExists) throw new AppError('এই ফোন নম্বরটি সংরক্ষিত', 409);

  const userExists = await User.findOne({ phone: normalizedPhone });
  if (userExists)
    throw new AppError('এই ফোন নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট খোলা হয়েছে', 409);

  const [passwordHash, transactionPinHash] = await Promise.all([
    bcrypt.hash(data.password, 12),
    bcrypt.hash(data.transactionPin, 12),
  ]);

  const geo = buildGeoPoint(data.location);

  const user = await User.create({
    fullName: data.fullName,
    phone: normalizedPhone,
    passwordHash,
    transactionPinHash,
    userId: newUserId(),
    division: data.division,
    status: 'ACTIVE',
    kycStatus: 'UNVERIFIED',
    ...(geo
      ? {
          location: geo,
          registerLocation: geo,
        }
      : {}),
  });

  await Wallet.create({
    userId: user._id,
    walletId: walletId(),
    currency: 'BDT',
  });

  try {
    await notifyAdmin(
      '👤 নতুন User Registration',
      `${user.fullName} (${user.phone}) — ${user.userId}`,
      'NEW_USER',
      {
        userId: String(user._id),
        userName: user.fullName,
        userPhone: user.phone,
        userUniqueId: user.userId,
        division: user.division,
      },
    );
  } catch (e: any) {
    console.error('[notify] admin new-user push failed:', e.message);
  }

  try {
    await notify(
      String(user._id),
      '🎉 QuickPayBD-তে স্বাগতম!',
      `স্বাগতম ${user.fullName}! আপনার অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে।`,
      'WELCOME',
      { userId: String(user._id) },
    );
  } catch (e: any) {
    console.error('[notify] user welcome push failed:', e.message);
  }

  const accessToken = signAccess(user._id.toString(), 'USER', 'USER');
  const refresh = await issueRefresh('USER', user._id.toString(), {});

  const freshAccount = await User.findById(user._id).lean();

  return {
    role: 'USER',
    actorType: 'USER',
    account: freshAccount || sanitizeUser(user),
    accessToken,
    ...refresh,
  };
};

// ─────────────────────────────────────────────────────────────
// Admin create
// ─────────────────────────────────────────────────────────────
export const createAdminAccount = async (
  data: {
    fullName: string;
    phone: string;
    password: string;
    role?: 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR';
    division?: string;
  },
  caller: { sub: string; role?: string; actorType?: string },
) => {
  if (caller.actorType !== 'ADMIN') {
    throw new AppError('শুধুমাত্র অ্যাডমিনরাই নতুন অ্যাডমিন তৈরি করতে পারবেন', 403);
  }
  if (caller.role !== 'SUPER_ADMIN' && caller.role !== 'ADMIN') {
    throw new AppError('আপনার অনুমতি নেই', 403);
  }
  if (data.role === 'SUPER_ADMIN' && caller.role !== 'SUPER_ADMIN') {
    throw new AppError('শুধুমাত্র SUPER_ADMIN নতুন SUPER_ADMIN তৈরি করতে পারবেন', 403);
  }

  if (data.division && !VALID_DIVISIONS.includes(data.division)) {
    throw new AppError('বিভাগ সঠিক নয়', 400);
  }

  const normalizedPhone = normalizePhone(data.phone);

  const phoneTaken =
    (await Admin.findOne({ phone: normalizedPhone })) ||
    (await User.findOne({ phone: normalizedPhone }));
  if (phoneTaken) throw new AppError('এই ফোন নম্বর ইতিমধ্যে ব্যবহৃত হচ্ছে', 409);

  const passwordHash = await bcrypt.hash(data.password, 12);

  const admin = await Admin.create({
    fullName: data.fullName,
    phone: normalizedPhone,
    passwordHash,
    role: data.role || 'ADMIN',
    division: data.division,
    status: 'ACTIVE',
    pinSet: false,
    createdBy: caller.sub,
  });

  try {
    await notifyAdmin(
      '👑 নতুন অ্যাডমিন তৈরি হয়েছে',
      `${admin.fullName} (${admin.phone}) — রোল: ${admin.role}`,
      'NEW_ADMIN',
      {
        adminId: String(admin._id),
        adminName: admin.fullName,
        adminPhone: admin.phone,
        adminRole: admin.role,
      },
    );
  } catch (e: any) {
    console.error('[notify] new-admin push failed:', e.message);
  }

  return { account: sanitizeAdmin(admin) };
};

// ─────────────────────────────────────────────────────────────
// PIN & REFRESH TOKEN FUNCTIONS
// ─────────────────────────────────────────────────────────────

export const verifyTransactionPin = async (userId: string, pin: string) => {
  if (!/^\d{4}$/.test(String(pin || ''))) {
    throw new AppError('পিন অবশ্যই ৪ সংখ্যার হতে হবে', 400);
  }

  const user = await User.findById(userId).select('+transactionPinHash');
  if (!user) throw new AppError('ইউজার খুঁজে পাওয়া যায়নি', 404);

  if (!user.transactionPinHash) {
    throw new AppError('পিন সেট করা হয়নি। অনুগ্রহ করে প্রথমে পিন সেট করুন।', 400);
  }

  if (user.pinLockedUntil && user.pinLockedUntil > new Date())
    throw new AppError('পিন সাময়িকভাবে লক করা আছে। পরে আবার চেষ্টা করুন।', 423);

  const ok = await bcrypt.compare(pin, user.transactionPinHash);
  if (!ok) {
    user.pinAttempts = (user.pinAttempts || 0) + 1;
    if (user.pinAttempts >= 5) {
      user.pinLockedUntil = new Date(Date.now() + 30 * 60_000);
      user.pinAttempts = 0;
    }
    await user.save();
    throw new AppError('পিন ভুল হয়েছে', 401);
  }
  if (user.pinAttempts) {
    user.pinAttempts = 0;
    await user.save();
  }
  return true;
};

export const setAdminPin = async (
  adminId: string,
  password: string,
  newPin: string,
) => {
  if (!/^\d{4}$/.test(newPin))
    throw new AppError('পিন অবশ্যই ৪ সংখ্যার হতে হবে', 400);
  const admin = await Admin.findById(adminId).select('+passwordHash +adminPinHash');
  if (!admin) throw new AppError('অ্যাডমিন খুঁজে পাওয়া যায়নি', 404);

  const ok = await bcrypt.compare(password, admin.passwordHash);
  if (!ok) throw new AppError('পাসওয়ার্ড সঠিক নয়', 401);

  admin.adminPinHash = await bcrypt.hash(newPin, 12);
  admin.pinSet = true;
  admin.pinAttempts = 0;
  admin.pinLockedUntil = undefined;
  await admin.save();

  try {
    await notifyAdmin(
      '🔐 অ্যাডমিন পিন সেট হয়েছে',
      `${admin.fullName} এর পিন সফলভাবে সেট করা হয়েছে`,
      'SECURITY',
      { adminId: String(admin._id) },
    );
  } catch (e: any) {
    console.error('[notify] admin pin push failed:', e.message);
  }

  return { pinSet: true };
};

export const verifyAdminPin = async (adminId: string, pin: string) => {
  if (!/^\d{4}$/.test(pin)) throw new AppError('পিন অবশ্যই ৪ সংখ্যার হতে হবে', 400);
  const admin = await Admin.findById(adminId).select('+adminPinHash');
  if (!admin) throw new AppError('অ্যাডমিন খুঁজে পাওয়া যায়নি', 404);
  if (!admin.pinSet || !admin.adminPinHash)
    throw new AppError('পিন সেট করা হয়নি। অনুগ্রহ করে প্রথমে পিন সেট করুন।', 400);
  if (admin.pinLockedUntil && admin.pinLockedUntil > new Date())
    throw new AppError('পিন সাময়িকভাবে লক করা আছে। পরে আবার চেষ্টা করুন।', 423);

  const ok = await bcrypt.compare(pin, admin.adminPinHash);
  if (!ok) {
    admin.pinAttempts = (admin.pinAttempts || 0) + 1;
    if (admin.pinAttempts >= 5) {
      admin.pinLockedUntil = new Date(Date.now() + 15 * 60_000);
      admin.pinAttempts = 0;
    }
    await admin.save();
    throw new AppError('পিন ভুল হয়েছে', 401);
  }

  if (admin.pinAttempts) {
    admin.pinAttempts = 0;
    await admin.save();
  }

  const pinToken = jwt.sign(
    { sub: adminId, actorType: 'ADMIN', pinVerified: true },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' },
  );
  return { pinToken, expiresAt: Date.now() + 10 * 60 * 1000 };
};

export const refreshTokens = async (
  raw: string,
  meta: { ip?: string; userAgent?: string } = {},
) => {
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const session = await DeviceSession.findOne({ refreshTokenHash: hash, revoked: false });
  if (!session || session.expiresAt < new Date())
    throw new AppError('রিফ্রেশ টোকেন সঠিক নয়', 401);

  session.revoked = true;
  await session.save();

  const actor =
    session.actorType === 'ADMIN'
      ? await Admin.findById(session.actorId)
      : await User.findById(session.actorId);
  if (!actor) throw new AppError('অ্যাকাউন্ট খুঁজে পাওয়া যায়নি', 401);

  const actorType = session.actorType as 'USER' | 'ADMIN';
  const role = actorType === 'ADMIN' ? (actor as any).role : 'USER';
  const accessToken = signAccess(session.actorId.toString(), role, actorType);

  const refresh = await issueRefresh(actorType, session.actorId.toString(), meta);
  return { accessToken, ...refresh };
};

// ─────────────────────────────────────────────────────────────
// CHANGE TRANSACTION PIN
// ─────────────────────────────────────────────────────────────
export const changeTransactionPin = async (
  userId: string,
  oldPin: string,
  newPin: string,
) => {
  if (!/^\d{4}$/.test(newPin)) {
    throw new AppError('নতুন পিন অবশ্যই ৪ সংখ্যার হতে হবে', 400);
  }

  const user = await User.findById(userId).select('+transactionPinHash');
  if (!user) throw new AppError('ইউজার খুঁজে পাওয়া যায়নি', 404);

  if (!user.transactionPinHash) {
    throw new AppError('পিন সেট করা হয়নি। অনুগ্রহ করে নতুন পিন সেট করুন।', 400);
  }

  if (user.pinLockedUntil && user.pinLockedUntil > new Date())
    throw new AppError('পিন সাময়িকভাবে লক করা আছে। পরে আবার চেষ্টা করুন।', 423);

  const ok = await bcrypt.compare(oldPin, user.transactionPinHash);
  if (!ok) {
    user.pinAttempts = (user.pinAttempts || 0) + 1;
    if (user.pinAttempts >= 5) {
      user.pinLockedUntil = new Date(Date.now() + 30 * 60_000);
      user.pinAttempts = 0;
    }
    await user.save();
    throw new AppError('বর্তমান পিন ভুল', 401);
  }

  user.transactionPinHash = await bcrypt.hash(newPin, 12);
  user.pinAttempts = 0;
  user.pinLockedUntil = undefined;
  await user.save();

  try {
    await notify(
      userId,
      '🔐 ট্রানজেকশন পিন পরিবর্তন হয়েছে',
      'আপনার ট্রানজেকশন পিন সফলভাবে পরিবর্তন হয়েছে।',
      'SECURITY',
      {},
    );
  } catch (e: any) {
    console.error('[notify] user pin push failed:', e.message);
  }

  return { changed: true };
};

// ═════════════════════════════════════════════════════════════
// FORGOT PASSWORD / PIN
// ═════════════════════════════════════════════════════════════

export const forgotPassword = async (phoneOrEmail: string) => {
  const isEmail = String(phoneOrEmail || '').includes('@');
  const normalizedPhone = isEmail ? '' : normalizePhone(phoneOrEmail);
  const emailLower = isEmail ? phoneOrEmail.toLowerCase().trim() : '';

  let actor: any = null;
  let actorType: 'USER' | 'ADMIN' = 'USER';

  if (isEmail) {
    actor = await User.findOne({ email: emailLower });
    if (!actor) {
      actor = await Admin.findOne({ email: emailLower });
      if (actor) actorType = 'ADMIN';
    }
  } else {
    actor = await User.findOne({ phone: normalizedPhone });
    if (!actor) {
      actor = await Admin.findOne({ phone: normalizedPhone });
      if (actor) actorType = 'ADMIN';
    }
  }

  if (!actor) throw new AppError('এই নম্বর/ইমেইল দিয়ে কোনো অ্যাকাউন্ট নেই', 404);
  if (!actor.email)
    throw new AppError(
      'এই অ্যাকাউন্টে কোনো ইমেইল সেট করা নেই। আগে প্রোফাইল থেকে ইমেইল সেট করুন।',
      400,
    );

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');

  actor.passwordResetCode = codeHash;
  actor.passwordResetExpires = new Date(Date.now() + 10 * 60_000);
  await actor.save();

  await sendMail(
    actor.email,
    'QuickPayBD — Password Reset Code',
    resetCodeEmail(code, 'password'),
  );

  const masked = actor.email.replace(/(.{2}).+(@.+)/, '$1***$2');
  return { sent: true, email: masked, actorType };
};

// ✅ FIXED: +transactionPinHash / +adminPinHash select
export const resetPasswordWithCode = async (
  phoneOrEmail: string,
  code: string,
  newPassword: string,
) => {
  if (!newPassword || newPassword.length < 6) {
    throw new AppError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে', 400);
  }

  const isEmail = String(phoneOrEmail || '').includes('@');
  const normalizedPhone = isEmail ? '' : normalizePhone(phoneOrEmail);
  const emailLower = isEmail ? phoneOrEmail.toLowerCase().trim() : '';
  const codeHash = crypto.createHash('sha256').update(String(code)).digest('hex');

  let actor: any = null;
  if (isEmail) {
    actor =
      (await User.findOne({ email: emailLower }).select(
        '+passwordResetCode +passwordResetExpires +transactionPinHash',
      )) ||
      (await Admin.findOne({ email: emailLower }).select(
        '+passwordResetCode +passwordResetExpires +adminPinHash',
      ));
  } else {
    actor =
      (await User.findOne({ phone: normalizedPhone }).select(
        '+passwordResetCode +passwordResetExpires +transactionPinHash',
      )) ||
      (await Admin.findOne({ phone: normalizedPhone }).select(
        '+passwordResetCode +passwordResetExpires +adminPinHash',
      ));
  }

  if (!actor) throw new AppError('অ্যাকাউন্ট খুঁজে পাওয়া যায়নি', 404);
  if (!actor.passwordResetCode || actor.passwordResetCode !== codeHash) {
    throw new AppError('Reset code সঠিক নয়', 400);
  }
  if (!actor.passwordResetExpires || actor.passwordResetExpires < new Date()) {
    throw new AppError('Reset code-এর মেয়াদ শেষ হয়েছে', 400);
  }

  actor.passwordHash = await bcrypt.hash(newPassword, 12);
  actor.passwordResetCode = undefined;
  actor.passwordResetExpires = undefined;
  actor.loginAttempts = 0;
  actor.lockedUntil = undefined;
  await actor.save();

  return { reset: true };
};

export const forgotPin = async (phoneOrEmail: string) => {
  const isEmail = String(phoneOrEmail || '').includes('@');
  const normalizedPhone = isEmail ? '' : normalizePhone(phoneOrEmail);
  const emailLower = isEmail ? phoneOrEmail.toLowerCase().trim() : '';

  let actor: any = null;
  let actorType: 'USER' | 'ADMIN' = 'USER';

  if (isEmail) {
    actor = await User.findOne({ email: emailLower });
    if (!actor) {
      actor = await Admin.findOne({ email: emailLower });
      if (actor) actorType = 'ADMIN';
    }
  } else {
    actor = await User.findOne({ phone: normalizedPhone });
    if (!actor) {
      actor = await Admin.findOne({ phone: normalizedPhone });
      if (actor) actorType = 'ADMIN';
    }
  }

  if (!actor) throw new AppError('এই নম্বর/ইমেইল দিয়ে কোনো অ্যাকাউন্ট নেই', 404);
  if (!actor.email)
    throw new AppError(
      'এই অ্যাকাউন্টে কোনো ইমেইল সেট করা নেই। আগে প্রোফাইল থেকে ইমেইল সেট করুন।',
      400,
    );

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');

  actor.pinResetCode = codeHash;
  actor.pinResetExpires = new Date(Date.now() + 10 * 60_000);
  await actor.save();

  await sendMail(
    actor.email,
    'QuickPayBD — PIN Reset Code',
    resetCodeEmail(code, 'pin'),
  );

  const masked = actor.email.replace(/(.{2}).+(@.+)/, '$1***$2');
  return { sent: true, email: masked, actorType };
};

// ✅ FIXED: +passwordHash select
export const resetPinWithCode = async (
  phoneOrEmail: string,
  code: string,
  newPin: string,
) => {
  if (!/^\d{4}$/.test(String(newPin || ''))) {
    throw new AppError('পিন অবশ্যই ৪ সংখ্যার হতে হবে', 400);
  }

  const isEmail = String(phoneOrEmail || '').includes('@');
  const normalizedPhone = isEmail ? '' : normalizePhone(phoneOrEmail);
  const emailLower = isEmail ? phoneOrEmail.toLowerCase().trim() : '';
  const codeHash = crypto.createHash('sha256').update(String(code)).digest('hex');

  let actor: any = null;
  if (isEmail) {
    actor =
      (await User.findOne({ email: emailLower }).select(
        '+pinResetCode +pinResetExpires +passwordHash',
      )) ||
      (await Admin.findOne({ email: emailLower }).select(
        '+pinResetCode +pinResetExpires +passwordHash',
      ));
  } else {
    actor =
      (await User.findOne({ phone: normalizedPhone }).select(
        '+pinResetCode +pinResetExpires +passwordHash',
      )) ||
      (await Admin.findOne({ phone: normalizedPhone }).select(
        '+pinResetCode +pinResetExpires +passwordHash',
      ));
  }

  if (!actor) throw new AppError('অ্যাকাউন্ট খুঁজে পাওয়া যায়নি', 404);
  if (!actor.pinResetCode || actor.pinResetCode !== codeHash) {
    throw new AppError('Reset code সঠিক নয়', 400);
  }
  if (!actor.pinResetExpires || actor.pinResetExpires < new Date()) {
    throw new AppError('Reset code-এর মেয়াদ শেষ হয়েছে', 400);
  }

  if (actor.constructor.modelName === 'Admin') {
    actor.adminPinHash = await bcrypt.hash(newPin, 12);
    actor.pinSet = true;
  } else {
    actor.transactionPinHash = await bcrypt.hash(newPin, 12);
  }
  actor.pinResetCode = undefined;
  actor.pinResetExpires = undefined;
  actor.pinAttempts = 0;
  actor.pinLockedUntil = undefined;
  await actor.save();

  return { reset: true };
};

// ═════════════════════════════════════════════════════════════
// UPDATE PROFILE (email + image + name + division)
// ═════════════════════════════════════════════════════════════
export const updateUserProfile = async (
  userId: string,
  data: {
    fullName?: string;
    email?: string;
    division?: string;
    profileImage?: string;
  },
) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError('ইউজার খুঁজে পাওয়া যায়নি', 404);

  if (data.email !== undefined) {
    const normalizedEmail = String(data.email || '').toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new AppError('সঠিক ইমেইল দিন', 400);
    }
    const exists = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: user._id },
    });
    if (exists) throw new AppError('এই ইমেইল ইতিমধ্যে ব্যবহৃত হচ্ছে', 409);
    const adminExists = await Admin.findOne({ email: normalizedEmail });
    if (adminExists) throw new AppError('এই ইমেইল ইতিমধ্যে ব্যবহৃত হচ্ছে', 409);
    user.email = normalizedEmail;
  }

  if (data.fullName) user.fullName = data.fullName.trim();
  if (data.division && VALID_DIVISIONS.includes(data.division)) {
    user.division = data.division;
  }
  if (data.profileImage !== undefined) {
    if (data.profileImage && data.profileImage.length > 2 * 1024 * 1024) {
      throw new AppError('Image too large (max ~1.5MB)', 400);
    }
    user.profileImage = data.profileImage;
  }

  await user.save();

  const fresh = await User.findById(user._id).lean();
  return { account: fresh };
};