import { Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import * as svc from '../services/pushService';

// ✅ VAPID public key — publicKey নামে return (frontend-compatible)
export const getVapidKey = asyncHandler(async (_req, res: Response) => {
  return ok(res, { publicKey: svc.getVapidPublicKey() });
});

// ✅ Subscribe — user + admin same controller
export const subscribe = asyncHandler(async (req: any, res: Response) => {
  const { subscription, actorType, userAgent } = req.body;
  const actorId = req.user.sub;

  if (!subscription?.endpoint || !subscription?.keys) {
    return ok(res, null, 'Invalid subscription');
  }

  // ✅ actorType: token থেকে নির্ধারণ (body-তে trust করবেন না)
  const resolvedActorType = req.user.actorType || actorType || 'USER';

  await svc.saveSubscriptionForActor(
    actorId,
    resolvedActorType,
    subscription,
    userAgent,
  );

  return ok(res, { subscribed: true });
});

export const unsubscribe = asyncHandler(async (req: any, res: Response) => {
  const { endpoint } = req.body;
  if (endpoint) await svc.removeSubscription(endpoint);
  return ok(res, { unsubscribed: true });
});