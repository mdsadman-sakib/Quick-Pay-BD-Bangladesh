// src/jobs/cleanup.ts
import OtpToken from '../models/OtpToken';

/**
 * Delete expired OTP tokens.
 * Runs periodically (see server.ts / cron schedule).
 */
export async function cleanupExpiredOtps() {
  try {
    const now = new Date();
    const result = await OtpToken.deleteMany({ expiresAt: { $lt: now } });
    if (result.deletedCount > 0) {
      console.log(`[cleanup] Removed ${result.deletedCount} expired OTP token(s)`);
    }
    return result.deletedCount;
  } catch (e: any) {
    console.error('[cleanup] Failed to remove expired OTPs:', e?.message);
    return 0;
  }
}

/**
 * Start the cleanup loop — runs once at startup, then every 10 minutes.
 */
export function startCleanupJob() {
  // run immediately (async, non-blocking)
  cleanupExpiredOtps().catch(() => {});

  // then every 10 minutes
  setInterval(() => {
    cleanupExpiredOtps().catch(() => {});
  }, 10 * 60 * 1000);
}