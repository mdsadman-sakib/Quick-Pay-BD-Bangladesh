import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IGiftBox extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  rewardPointsUsed: number;
  bonusAmount: number;
  paymentAmount: number;
  totalAmount: number;
  status:
    | 'LOCKED'
    | 'AVAILABLE'
    | 'PENDING_APPROVAL'
    | 'CLAIMED'
    | 'REJECTED'
    | 'EXPIRED';
  title: string;
  description?: string;
  claimedAt?: Date;
  approvedAt?: Date;
  approvedBy?: Types.ObjectId;
  rejectedAt?: Date;
  rejectedBy?: Types.ObjectId;
  rejectionReason?: string;
  expiresAt?: Date;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const GiftBoxSchema = new Schema<IGiftBox>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    rewardPointsUsed: { type: Number, required: true, min: 0, default: 0 },
    bonusAmount: { type: Number, required: true, min: 0, default: 0 },
    paymentAmount: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: [
        'LOCKED',
        'AVAILABLE',
        'PENDING_APPROVAL',
        'CLAIMED',
        'REJECTED',
        'EXPIRED',
      ],
      default: 'LOCKED',
      index: true,
    },
    title: { type: String, required: true, default: 'Bonus Gift Box' },
    description: { type: String },
    claimedAt: { type: Date },
    approvedAt: { type: Date },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    rejectedAt: { type: Date },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    rejectionReason: { type: String },
    expiresAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

GiftBoxSchema.index({ userId: 1, status: 1 });

export const GiftBox = mongoose.model<IGiftBox>('GiftBox', GiftBoxSchema);