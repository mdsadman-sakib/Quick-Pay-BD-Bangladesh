import { Response, NextFunction } from 'express';
import { fail } from '../utils/response';
import { AdminRole, PERMISSIONS } from '../config/constants';


export const requirePermission = (perm: string) =>
  (req: any, res: Response, next: NextFunction) => {
    if (req.user?.actorType !== 'ADMIN') return fail(res, 'Admin only', 403);
    const perms = PERMISSIONS[req.user.role as AdminRole] || [];
    if (perms.includes('*') || perms.includes(perm)) return next();
    return fail(res, `Missing permission: ${perm}`, 403);
  };