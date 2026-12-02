// src/services/notificationService.ts
import Notification from '../models/Notification';
import Admin from '../models/Admin';
import {
  sendPushToUser,
  sendPushToAdmins,
  sendPushToAllUsers,
} from './pushService';

// ═════════════════════════════════════════════════════════════
// ✅ USER notification — DB save + push
// ═════════════════════════════════════════════════════════════
export const notify = async (
  userId: string,
  title: string,
  body: string,
  type: string,
  meta?: any,
) => {
  const notification = await Notification.create({
    userId,
    recipientType: 'USER',
    title,
    body,
    type,
    meta,
    read: false,
  });

  try {
    await sendPushToUser(userId, {
      title,
      body,
      tag: `qp-${type}-${Date.now()}`,
      sound: '/sounds/notification.mp3',
      data: {
        type,
        notificationId: String(notification._id),
        ...(meta || {}),
      },
      url: getNotificationUrl(type),
    });
    console.log('✅ [Notify] User push sent:', userId);
  } catch (err: any) {
    console.error('❌ [Notify] User push failed:', err.message);
  }

  return notification;
};

// ═════════════════════════════════════════════════════════════
// ✅ ADMIN notification — প্রতি active admin-এর জন্য DB save + push
// ═════════════════════════════════════════════════════════════
export const notifyAdmin = async (
  title: string,
  body: string,
  type: string,
  meta?: any,
) => {
  try {
    const admins = await Admin.find({ status: 'ACTIVE' }).select('_id');

    if (admins.length === 0) {
      console.warn('⚠️ [Notify] No active admins to notify');
      return;
    }

    const docs = admins.map((a) => ({
      userId: a._id,
      recipientType: 'ADMIN' as const,
      title,
      body,
      type,
      meta,
      read: false,
    }));

    await Notification.insertMany(docs);
    console.log(
      `✅ [Notify] Admin notifications saved for ${admins.length} admin(s)`,
    );

    await sendPushToAdmins({
      title,
      body,
      tag: `qp-admin-${type}-${Date.now()}`,
      sound: '/sounds/notification.mp3',
      data: {
        type,
        ...(meta || {}),
      },
      url: getNotificationUrl(type, true),
    });
    console.log('✅ [Notify] Admin push sent');
  } catch (err: any) {
    console.error('❌ [Notify] Admin notify failed:', err.message);
  }
};

// ═════════════════════════════════════════════════════════════
// ✅ Broadcast — সব user
// ═════════════════════════════════════════════════════════════
export const notifyAllUsers = async (
  title: string,
  body: string,
  type: string,
  meta?: any,
) => {
  try {
    await sendPushToAllUsers({
      title,
      body,
      tag: `qp-broadcast-${Date.now()}`,
      sound: '/sounds/notification.mp3',
      data: { type, ...(meta || {}) },
      url: getNotificationUrl(type),
    });
    console.log('✅ [Notify] Broadcast sent');
  } catch (err: any) {
    console.error('❌ [Notify] Broadcast failed:', err.message);
  }
};

// ═════════════════════════════════════════════════════════════
// URL helper
// ═════════════════════════════════════════════════════════════
function getNotificationUrl(type: string, isAdmin = false): string {
  if (isAdmin) {
    const adminMap: Record<string, string> = {
      ADD_MONEY_REQUEST: '/add-money',
      SUPPORT_TICKET: '/support',
      WITHDRAW_REQUEST: '/transactions',
      GIFT_BOX_CLAIM: '/gift-box',
      NEW_USER: '/users',
      SEND_MONEY_REQUEST: '/transactions',
      NEW_ADMIN: '/admins',
      TRANSACTION_APPROVED: '/transactions',
      TRANSACTION_REJECTED: '/transactions',
      SECURITY: '/dashboard',
    };
    return adminMap[type] || '/dashboard';
  }

  const userMap: Record<string, string> = {
    GIFT_BOX: '/home',
    GIFT_BOX_APPROVED: '/home',
    GIFT_BOX_REJECTED: '/home',
    ADD_MONEY_APPROVED: '/home',
    ADD_MONEY_REJECTED: '/home',
    TRANSACTION: '/transactions',
    SUPPORT_REPLY: '/support',
    NOTICE: '/notices',
    BANNER: '/home',
    ACCOUNT_UPDATE: '/home',
    SECURITY: '/home',
    TRANSACTION_APPROVED: '/transactions',
    TRANSACTION_REJECTED: '/transactions',
    WELCOME: '/home',
  };
  return userMap[type] || '/notifications';
}

// ═════════════════════════════════════════════════════════════
// USER read operations
// ═════════════════════════════════════════════════════════════
export const listMine = (userId: string) =>
  Notification.find({ userId, recipientType: 'USER' })
    .sort({ createdAt: -1 })
    .limit(100);

export const markRead = (userId: string, id: string) =>
  Notification.findOneAndUpdate(
    { _id: id, userId, recipientType: 'USER' },
    { read: true },
    { new: true },
  );

export const markAllRead = (userId: string) =>
  Notification.updateMany(
    { userId, recipientType: 'USER', read: false },
    { read: true },
  );

export const deleteNotification = (userId: string, id: string) =>
  Notification.findOneAndDelete({
    _id: id,
    userId,
    recipientType: 'USER',
  });

export const unreadCount = (userId: string) =>
  Notification.countDocuments({
    userId,
    recipientType: 'USER',
    read: false,
  });

export const clearAll = (userId: string) =>
  Notification.deleteMany({ userId, recipientType: 'USER', read: true });

// ═════════════════════════════════════════════════════════════
// ✅ ADMIN read operations
// ═════════════════════════════════════════════════════════════
export const listMineAdmin = (adminId: string) =>
  Notification.find({ userId: adminId, recipientType: 'ADMIN' })
    .sort({ createdAt: -1 })
    .limit(100);

export const markReadAdmin = (adminId: string, id: string) =>
  Notification.findOneAndUpdate(
    { _id: id, userId: adminId, recipientType: 'ADMIN' },
    { read: true },
    { new: true },
  );

export const markAllReadAdmin = (adminId: string) =>
  Notification.updateMany(
    { userId: adminId, recipientType: 'ADMIN', read: false },
    { read: true },
  );

export const deleteNotificationAdmin = (adminId: string, id: string) =>
  Notification.findOneAndDelete({
    _id: id,
    userId: adminId,
    recipientType: 'ADMIN',
  });

export const unreadCountAdmin = (adminId: string) =>
  Notification.countDocuments({
    userId: adminId,
    recipientType: 'ADMIN',
    read: false,
  });

export const clearAllAdmin = (adminId: string) =>
  Notification.deleteMany({
    userId: adminId,
    recipientType: 'ADMIN',
    read: true,
  });