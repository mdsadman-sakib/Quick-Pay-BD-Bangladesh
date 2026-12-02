import PushSubscription, { PushActorType } from '../models/PushSubscription';
import { env } from '../config/env';

// ═══════════════════════════════════════════════════════════
// web-push (ESM) — lazy dynamic import
// ═══════════════════════════════════════════════════════════
let webpushInstance: any = null;
let webpushReady: Promise<any> | null = null;

async function getWebPush() {
  if (webpushInstance) return webpushInstance;

  if (!webpushReady) {
    webpushReady = import('web-push').then((mod) => {
      const wp = (mod as any).default ?? mod;
      webpushInstance = wp;
      return wp;
    });
  }

  return webpushReady;
}

// ✅ Initialize VAPID (lazy)
let vapidConfigured = false;
async function ensureVapid() {
  if (vapidConfigured) return;

  const webpush = await getWebPush();

  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(
      env.VAPID_EMAIL,
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY,
    );
    vapidConfigured = true;
  } else {
    console.warn('[push] VAPID keys not configured — push disabled');
  }
}

export const getVapidPublicKey = () => env.VAPID_PUBLIC_KEY;

// ═══════════════════════════════════════════════════════════
// Subscribe / Unsubscribe
// ═══════════════════════════════════════════════════════════
export const saveSubscriptionForActor = async (
  actorId: string,
  actorType: PushActorType,
  subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  },
  userAgent?: string,
) => {
  await PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      actorId,
      actorType,
      endpoint: subscription.endpoint,
      keys: subscription.keys,
      userAgent,
    },
    { upsert: true, new: true },
  );
  return { saved: true };
};

export const removeSubscription = async (endpoint: string) => {
  await PushSubscription.deleteOne({ endpoint });
  return { removed: true };
};

// ═══════════════════════════════════════════════════════════
// ✅ Send push — sound + vibration সহ
// ═══════════════════════════════════════════════════════════
async function sendPush(
  query: any,
  payload: {
    title: string;
    body: string;
    data?: any;
    icon?: string;
    tag?: string;
    sound?: string;
    url?: string;
  },
) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    console.warn('[push] VAPID not configured — skipping send');
    return [];
  }

  await ensureVapid();
  const webpush = await getWebPush();

  const subscriptions = await PushSubscription.find(query);

  if (subscriptions.length === 0) {
    console.log('[push] No subscribers for', query);
    return [];
  }

  const finalPayload = {
    title: payload.title,
    body: payload.body,
    icon: payload.icon || '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag || `qp-${Date.now()}`,
    requireInteraction: true,
    renotify: true,
    vibrate: [300, 150, 300],
    sound: payload.sound || '/sounds/notification.mp3',
    silent: false,
    data: {
      ...(payload.data || {}),
      url: payload.url || '/notifications',
    },
    actions: [
      { action: 'open', title: 'খুলুন' },
      { action: 'close', title: 'বন্ধ করুন' },
    ],
  };

  const results = await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify(finalPayload),
          {
            TTL: 60 * 60 * 24,
            urgency: 'high',
          },
        );
        return { ok: true, id: sub._id };
      } catch (e: any) {
        if (e.statusCode === 404 || e.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: sub._id });
          console.log('[push] Removed invalid subscription:', sub._id);
        }
        return { ok: false, id: sub._id, error: e.message };
      }
    }),
  );

  const success = results.filter(
    (r) => r.status === 'fulfilled' && r.value.ok,
  ).length;

  console.log(`[push] Sent to ${subscriptions.length}, success: ${success}`);

  return results;
}

// ═══════════════════════════════════════════════════════════
// Public API
// ═══════════════════════════════════════════════════════════
export const sendPushToAdmins = (payload: any) =>
  sendPush({ actorType: 'ADMIN' }, payload);

export const sendPushToAdmin = (adminId: string, payload: any) =>
  sendPush({ actorType: 'ADMIN', actorId: adminId }, payload);

export const sendPushToUser = (userId: string, payload: any) =>
  sendPush({ actorType: 'USER', actorId: userId }, payload);

export const sendPushToAllUsers = (payload: any) =>
  sendPush({ actorType: 'USER' }, payload);

export const sendPushToEveryone = async (payload: any) => {
  const [adminRes, userRes] = await Promise.allSettled([
    sendPush({ actorType: 'ADMIN' }, payload),
    sendPush({ actorType: 'USER' }, payload),
  ]);
  return { adminRes, userRes };
};