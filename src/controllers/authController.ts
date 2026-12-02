import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok, fail } from '../utils/response';
import * as authService from '../services/authService';

// ─────────────────────────────────────────────────────────────
// 🔧 Location helper
// ─────────────────────────────────────────────────────────────
function normalizeLocation(raw: any): {
  lat: number;
  lng: number;
  accuracy?: number;
} | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const lat = typeof raw.lat === 'number' ? raw.lat : undefined;
  const lng = typeof raw.lng === 'number' ? raw.lng : undefined;
  if (lat === undefined || lng === undefined) return undefined;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return undefined;
  return {
    lat,
    lng,
    accuracy: typeof raw.accuracy === 'number' ? raw.accuracy : undefined,
  };
}

// ─────────────────────────────────────────────────────────────
// 1. UNIFIED AUTHENTICATION
// ─────────────────────────────────────────────────────────────

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { phone, password, location } = req.body;
  const loc = normalizeLocation(location);

  const result = await authService.unifiedLogin(phone, password, {
    ip: req.ip,
    userAgent: req.headers['user-agent'],
    location: loc,
  });

  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 864e5,
    path: '/api/v1/auth',
  });

  return ok(res, result, 'Login successful');
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { fullName, phone, password, transactionPin, division, location } = req.body;
  const loc = normalizeLocation(location);

  const result = await authService.registerPublicUser({
    fullName,
    phone,
    password,
    transactionPin,
    division,
    location: loc,
  });

  return ok(res, result, 'Account created successfully', 201);
});

export const createAdmin = asyncHandler(async (req: any, res: Response) => {
  const { fullName, phone, password, role, division } = req.body;

  const result = await authService.createAdminAccount(
    { fullName, phone, password, role, division },
    req.user,
  );

  return ok(res, result, 'Admin created successfully', 201);
});

// ─────────────────────────────────────────────────────────────
// 2. ADMIN PIN MANAGEMENT
// ─────────────────────────────────────────────────────────────

export const adminSetPin = asyncHandler(async (req: any, res: Response) => {
  const { password, pin } = req.body as { password: string; pin: string };
  if (!password || !pin) return fail(res, 'password and pin are required', 400);

  const result = await authService.setAdminPin(req.user.sub, password, pin);
  return ok(res, result, 'PIN set successfully');
});

export const adminVerifyPin = asyncHandler(async (req: any, res: Response) => {
  const { pin } = req.body as { pin: string };
  if (!pin) return fail(res, 'pin is required', 400);

  const result = await authService.verifyAdminPin(req.user.sub, pin);
  return ok(res, result, 'PIN verified');
});

// ✅ FIX: verifyUserPin — service ব্যবহার, attempts/lockout সহ
export const verifyUserPin = asyncHandler(async (req: any, res: Response) => {
  const { pin } = req.body as { pin: string };
  if (!pin || pin.length !== 4) return fail(res, 'Valid 4-digit PIN is required', 400);

  await authService.verifyTransactionPin(req.user.sub, pin);
  return ok(res, { verified: true }, 'PIN verified successfully');
});

// Change PIN (logged-in user, knows old PIN)
export const changeUserPin = asyncHandler(async (req: any, res: Response) => {
  const { oldPin, newPin } = req.body as { oldPin: string; newPin: string };
  if (!oldPin || !newPin) return fail(res, 'oldPin and newPin required', 400);

  const result = await authService.changeTransactionPin(req.user.sub, oldPin, newPin);
  return ok(res, result, 'Transaction PIN updated');
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const raw = req.cookies?.refreshToken || req.body.refreshToken;
  if (!raw) return fail(res, 'Refresh token missing', 401);

  const result = await authService.refreshTokens(raw, {
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  return ok(res, result, 'Token refreshed');
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie('refreshToken', { path: '/api/v1/auth' });
  res.clearCookie('refreshToken', { path: '/api/v1/admin/auth' });
  return ok(res, null, 'Logged out');
});

// ═════════════════════════════════════════════════════════════
// ✅ NEW: FORGOT PASSWORD / PIN
// ═════════════════════════════════════════════════════════════
export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { phoneOrEmail } = req.body;
  if (!phoneOrEmail) return fail(res, 'phoneOrEmail is required', 400);
  const result = await authService.forgotPassword(phoneOrEmail);
  return ok(res, result, 'Reset code sent to your email');
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { phoneOrEmail, code, newPassword } = req.body;
  if (!phoneOrEmail || !code || !newPassword) {
    return fail(res, 'phoneOrEmail, code and newPassword are required', 400);
  }
  const result = await authService.resetPasswordWithCode(phoneOrEmail, code, newPassword);
  return ok(res, result, 'Password reset successful');
});

export const forgotPin = asyncHandler(async (req: Request, res: Response) => {
  const { phoneOrEmail } = req.body;
  if (!phoneOrEmail) return fail(res, 'phoneOrEmail is required', 400);
  const result = await authService.forgotPin(phoneOrEmail);
  return ok(res, result, 'PIN reset code sent to your email');
});

export const resetPin = asyncHandler(async (req: Request, res: Response) => {
  const { phoneOrEmail, code, newPin } = req.body;
  if (!phoneOrEmail || !code || !newPin) {
    return fail(res, 'phoneOrEmail, code and newPin are required', 400);
  }
  const result = await authService.resetPinWithCode(phoneOrEmail, code, newPin);
  return ok(res, result, 'PIN reset successful');
});

// ═════════════════════════════════════════════════════════════
// ✅ NEW: UPDATE PROFILE
// ═════════════════════════════════════════════════════════════
export const updateProfile = asyncHandler(async (req: any, res: Response) => {
  const { fullName, email, division, profileImage } = req.body;
  const result = await authService.updateUserProfile(req.user.sub, {
    fullName,
    email,
    division,
    profileImage,
  });
  return ok(res, result, 'Profile updated successfully');
});