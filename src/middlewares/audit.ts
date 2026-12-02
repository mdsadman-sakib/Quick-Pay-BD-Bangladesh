import { Response, NextFunction } from 'express';
import AuditLog from '../models/AuditLog';

export const audit = (action: string, resourceType: string) =>
  async (req: any, res: Response, next: NextFunction) => {
    res.on('finish', async () => {
      if (res.statusCode < 400) {
        try {
          await AuditLog.create({
            actorType: req.user?.actorType, actorId: req.user?.sub,
            action, resourceType, resourceId: req.params.id,
            ip: req.ip, userAgent: req.headers['user-agent'],
          });
        } catch { /* swallow */ }
      }
    });
    next();
  };