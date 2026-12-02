import mongoose, { Types } from 'mongoose';
import { GiftBox } from '../models/GiftBox';
import User from '../models/User';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import { notify, notifyAdmin } from './notificationService';

const genTxId = () =>
  'TX' +
  Date.now().toString(36).toUpperCase().slice(-8) +
  Math.random().toString(36).slice(2, 6).toUpperCase();

// ═════════════════════════════════════════════════════════════
// ADMIN: CREATE GIFT BOX
// ═════════════════════════════════════════════════════════════
export const createGiftBox = async (payload: {
  userId: string;
  rewardPointsUsed: number;
  bonusAmount: number;
  paymentAmount?: number;
  title?: string;
  description?: string;
  expiresAt?: Date;
  createdBy?: string;
}) => {
  const {
    userId,
    rewardPointsUsed,
    bonusAmount,
    paymentAmount = 0,
    title = 'Bonus Gift Box',
    description,
    expiresAt,
    createdBy,
  } = payload;

  if (rewardPointsUsed < 0 || bonusAmount < 0) {
    throw new Error('Invalid amount');
  }

  await GiftBox.updateMany(
    { userId, status: 'AVAILABLE' },
    { $set: { status: 'EXPIRED' } },
  );

  const box = await GiftBox.create({
    userId: new Types.ObjectId(userId),
    rewardPointsUsed,
    bonusAmount,
    paymentAmount,
    totalAmount: paymentAmount + bonusAmount,
    status: 'AVAILABLE',
    title,
    description,
    expiresAt,
    createdBy: createdBy ? new Types.ObjectId(createdBy) : undefined,
  });

  // ✅ User notification (sound)
  try {
    await notify(
      userId,
      '🎁 নতুন Gift Box এসেছে!',
      `৳${bonusAmount.toLocaleString()} bonus claim করতে পারবেন। ${rewardPointsUsed > 0 ? `${rewardPointsUsed} reward point লাগবে।` : ''
      }`,
      'GIFT_BOX',
      { giftBoxId: String(box._id), bonusAmount, rewardPointsUsed },
    );
  } catch (e: any) {
    console.error('[notify] user gift box push failed:', e.message);
  }

  return box;
};



/**
 * USER: GET OWN REWARD POINTS
 */
export const getRewardPoints = async (userId: string) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error('Invalid user ID');
  }

  const user = await User.findById(userId)
    .select('rewardPoints')
    .lean();

  if (!user) {
    throw new Error('User not found');
  }

  return {
    rewardPoints: user.rewardPoints ?? 0,
  };
};
// ═════════════════════════════════════════════════════════════
// USER: GET ACTIVE GIFT BOX
// ═════════════════════════════════════════════════════════════
export const getActiveGiftBox = async (userId: string) => {
  return GiftBox.findOne({
    userId: new Types.ObjectId(userId),
    status: 'AVAILABLE',
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: new Date() } },
    ],
  }).sort({ createdAt: -1 });
};

// ═════════════════════════════════════════════════════════════
// USER: CLAIM → PENDING_APPROVAL
// ═════════════════════════════════════════════════════════════
export const claimGiftBox = async (userId: string, giftBoxId: string) => {
  const box = await GiftBox.findOne({
    _id: new Types.ObjectId(giftBoxId),
    userId: new Types.ObjectId(userId),
    status: 'AVAILABLE',
  });

  if (!box) throw new Error('Gift box পাওয়া যায়নি বা already claimed');

  if (box.expiresAt && box.expiresAt < new Date()) {
    box.status = 'EXPIRED';
    await box.save();
    throw new Error('Gift box expired');
  }

  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');

  if ((user.rewardPoints || 0) < box.rewardPointsUsed) {
    throw new Error(
      `পর্যাপ্ত Reward Point নেই। লাগবে ${box.rewardPointsUsed}, আছে ${user.rewardPoints || 0
      }`,
    );
  }

  user.rewardPoints = (user.rewardPoints || 0) - box.rewardPointsUsed;
  await user.save();

  box.status = 'PENDING_APPROVAL';
  box.claimedAt = new Date();
  await box.save();

  // ✅ User notification
  try {
    await notify(
      userId,
      '⏳ Gift Box Claim জমা হয়েছে',
      `৳${box.bonusAmount.toLocaleString()} claim request জমা হয়েছে। Admin approve করলে টাকা যাবে।`,
      'GIFT_BOX_PENDING',
      { giftBoxId: String(box._id), bonusAmount: box.bonusAmount },
    );
  } catch (e: any) {
    console.error('[notify] user claim push failed:', e.message);
  }

  // ✅ Admin notification (sound)
  try {
    await notifyAdmin(
      '🎁 নতুন Gift Box Claim',
      `${user.fullName} (${user.phone}) — ৳${box.bonusAmount.toLocaleString()} claim request`,
      'GIFT_BOX_CLAIM',
      {
        giftBoxId: String(box._id),
        userId,
        bonusAmount: box.bonusAmount,
        userName: user.fullName,
        userPhone: user.phone,
      },
    );
  } catch (e: any) {
    console.error('[notify] admin claim push failed:', e.message);
  }

  return {
    success: true,
    message: 'Claim request submitted — admin approve করলে টাকা যাবে',
    status: 'PENDING_APPROVAL',
    bonusAmount: box.bonusAmount,
    remainingRewardPoints: user.rewardPoints,
  };
};

// ═════════════════════════════════════════════════════════════
// ADMIN: APPROVE → টাকা credit
// ═════════════════════════════════════════════════════════════
export const approveGiftBoxClaim = async (
  giftBoxId: string,
  adminId: string,
) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const box = await GiftBox.findOne({
      _id: new Types.ObjectId(giftBoxId),
      status: 'PENDING_APPROVAL',
    }).session(session);

    if (!box)
      throw new Error('Gift box claim পাওয়া যায়নি বা already processed');

    const user = await User.findById(box.userId).session(session);
    if (!user) throw new Error('User not found');

    const wallet = await Wallet.findOne({ userId: user._id }).session(session);
    if (!wallet) throw new Error('Wallet not found');
    if (wallet.status === 'FROZEN') throw new Error('Wallet is frozen');

    const beforeBalance = wallet.availableBalance || 0;
    const afterBalance = beforeBalance + box.bonusAmount;

    wallet.availableBalance = afterBalance;
    await wallet.save({ session });

    const txId_ = genTxId();

    await Transaction.create(
      [
        {
          transactionId: txId_,
          type: 'ADJUSTMENT',
          status: 'COMPLETED',
          amount: box.bonusAmount,
          fee: 0,
          commission: 0,
          receiverId: user._id,
          paymentMethod: 'GIFT_BOX',
          description: `Gift Box Claim Approved — ${box.title}`,
          metadata: {
            giftBoxId: String(box._id),
            rewardPointsUsed: box.rewardPointsUsed,
            paymentAmount: box.paymentAmount,
            bonusAmount: box.bonusAmount,
            approvedBy: adminId,
          },
        },
      ],
      { session },
    );

    box.status = 'CLAIMED';
    box.approvedAt = new Date();
    box.approvedBy = new Types.ObjectId(adminId);
    await box.save({ session });

    await session.commitTransaction();
    session.endSession();

    // ✅ User notification (sound)
    try {
      await notify(
        String(user._id),
        '✅ Gift Box Approve হয়েছে!',
        `৳${box.bonusAmount.toLocaleString()} আপনার wallet এ যোগ হয়েছে। নতুন balance: ৳${(
          afterBalance / 100
        ).toLocaleString()}`,
        'GIFT_BOX_APPROVED',
        {
          giftBoxId: String(box._id),
          bonusAmount: box.bonusAmount,
          newBalance: afterBalance,
          transactionId: txId_,
        },
      );
    } catch (e: any) {
      console.error('[notify] approve user push failed:', e.message);
    }

    // ✅ Admin notification
    try {
      await notifyAdmin(
        '✅ Gift Box Claim Approve হয়েছে',
        `${user.fullName} কে ৳${box.bonusAmount.toLocaleString()} credit দেওয়া হয়েছে`,
        'GIFT_BOX_APPROVED',
        { giftBoxId: String(box._id), userId: String(user._id) },
      );
    } catch (e: any) {
      console.error('[notify] approve admin push failed:', e.message);
    }

    return {
      success: true,
      claimedAmount: box.bonusAmount,
      newWalletBalance: afterBalance,
      transactionId: txId_,
    };
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    throw err;
  }
};

// ═════════════════════════════════════════════════════════════
// ADMIN: REJECT → reward point ফেরত
// ═════════════════════════════════════════════════════════════
export const rejectGiftBoxClaim = async (
  giftBoxId: string,
  adminId: string,
  reason?: string,
) => {
  const box = await GiftBox.findOne({
    _id: new Types.ObjectId(giftBoxId),
    status: 'PENDING_APPROVAL',
  });

  if (!box)
    throw new Error('Gift box claim পাওয়া যায়নি বা already processed');

  const user = await User.findById(box.userId);
  if (user) {
    user.rewardPoints = (user.rewardPoints || 0) + box.rewardPointsUsed;
    await user.save();
  }

  box.status = 'REJECTED';
  box.rejectedAt = new Date();
  box.rejectedBy = new Types.ObjectId(adminId);
  box.rejectionReason = reason || 'Rejected by admin';
  await box.save();

  // ✅ User notification
  if (user) {
    try {
      await notify(
        String(user._id),
        '❌ Gift Box Claim Reject হয়েছে',
        `কারণ: ${reason || 'Rejected by admin'}। আপনার ${box.rewardPointsUsed
        } reward points ফেরত দেওয়া হয়েছে।`,
        'GIFT_BOX_REJECTED',
        {
          giftBoxId: String(box._id),
          rewardPointsRefunded: box.rewardPointsUsed,
          reason,
        },
      );
    } catch (e: any) {
      console.error('[notify] reject user push failed:', e.message);
    }
  }

  // ✅ Admin notification
  try {
    await notifyAdmin(
      '❌ Gift Box Claim Reject হয়েছে',
      `${user?.fullName || 'User'} — কারণ: ${reason || 'Rejected'}`,
      'GIFT_BOX_REJECTED',
      { giftBoxId: String(box._id), reason },
    );
  } catch (e: any) {
    console.error('[notify] reject admin push failed:', e.message);
  }

  return {
    success: true,
    message: 'Claim rejected — reward points refunded',
    rewardPointsRefunded: box.rewardPointsUsed,
  };
};

// ═════════════════════════════════════════════════════════════
// ADMIN: DELETE SINGLE
// ═════════════════════════════════════════════════════════════
export const deleteGiftBox = async (giftBoxId: string, adminId: string) => {
  const box = await GiftBox.findById(giftBoxId);
  if (!box) throw new Error('Gift box not found');

  if (box.status === 'PENDING_APPROVAL') {
    throw new Error(
      'Pending approval gift box delete করা যাবে না। আগে approve বা reject করুন।',
    );
  }

  await GiftBox.findByIdAndDelete(giftBoxId);

  return {
    success: true,
    deletedId: giftBoxId,
    deletedStatus: box.status,
    message: 'Gift box deleted successfully',
  };
};

// ═════════════════════════════════════════════════════════════
// ADMIN: BULK DELETE HISTORY
// ═════════════════════════════════════════════════════════════
export const deleteGiftBoxHistory = async (
  userId?: string,
  adminId?: string,
) => {
  const filter: any = {
    status: { $in: ['CLAIMED', 'REJECTED', 'EXPIRED'] },
  };
  if (userId) filter.userId = new Types.ObjectId(userId);

  const result = await GiftBox.deleteMany(filter);

  return {
    success: true,
    deletedCount: result.deletedCount,
    message: `${result.deletedCount} gift box(es) deleted`,
  };
};

// ═════════════════════════════════════════════════════════════
// ADMIN: REWARD POINTS
// ═════════════════════════════════════════════════════════════
export const setRewardPoints = async (userId: string, points: number) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { rewardPoints: points } },
    { new: true },
  );
  if (!user) throw new Error('User not found');

  // ✅ User notification
  try {
    await notify(
      userId,
      '⭐ Reward Points Update',
      `আপনার reward points এখন: ${points}`,
      'REWARD_UPDATE',
      { rewardPoints: points },
    );
  } catch (e: any) {
    console.error('[notify] reward update push failed:', e.message);
  }

  return { userId, rewardPoints: user.rewardPoints };
};

export const adjustRewardPoints = async (userId: string, delta: number) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { $inc: { rewardPoints: delta } },
    { new: true },
  );
  if (!user) throw new Error('User not found');
  if (user.rewardPoints < 0) {
    user.rewardPoints = 0;
    await user.save();
  }

  // ✅ User notification
  try {
    await notify(
      userId,
      delta > 0 ? '⭐ Reward Points যোগ হয়েছে' : '⭐ Reward Points কাটা হয়েছে',
      `${delta > 0 ? '+' : ''}${delta} points — এখন: ${user.rewardPoints}`,
      'REWARD_UPDATE',
      { delta, rewardPoints: user.rewardPoints },
    );
  } catch (e: any) {
    console.error('[notify] reward adjust push failed:', e.message);
  }

  return { userId, rewardPoints: user.rewardPoints };
};