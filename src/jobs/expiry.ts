import Notice from '../models/Notice';
import { logger } from '../utils/logger';

export const startExpiryJob = () => {
  setInterval(async () => {
    try {
      const r = await Notice.updateMany(
        { published: true, expiresAt: { $lt: new Date() } },
        { $set: { published: false } },
      );
      if (r.modifiedCount) logger.info(`Expired notices: ${r.modifiedCount}`);
    } catch (e) { logger.error('Expiry failed', e); }
  }, 30 * 60_000);
};