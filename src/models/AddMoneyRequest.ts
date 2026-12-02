import mongoose, { Schema, Document } from 'mongoose';

export type AddMoneyStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export interface IAddMoneyRequest extends Document {
  userId: mongoose.Types.ObjectId;
  amount: number;
  status: AddMoneyStatus;
  paymentMethod?: string;
  senderNumber?: string;
  transactionRef: string;
  proofUrl?: string;
  transactionId?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  internalNotes?: string;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IAddMoneyRequest>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    paymentMethod: String,
    senderNumber: String,
    transactionRef: { type: String, required: true },
    proofUrl: String,
    transactionId: String,
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    reviewedAt: Date,
    internalNotes: String,
    rejectionReason: String,
  },
  { timestamps: true },
);

export default mongoose.model<IAddMoneyRequest>('AddMoneyRequest', schema);