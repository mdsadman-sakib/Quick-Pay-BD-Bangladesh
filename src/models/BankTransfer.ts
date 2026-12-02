import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IBankTransfer extends Document {
  userId: Types.ObjectId;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REJECTED';
  transactionId: string;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IBankTransfer>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,      // ✅ required
      index: true,
    },
    bankName: { type: String, required: true },
    accountNumber: { type: String, required: true },
    accountName: { type: String, required: true },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'COMPLETED', 'FAILED', 'REJECTED'],   // ✅ REJECTED যোগ
      default: 'PENDING',
      index: true,
    },
    transactionId: {
      type: String,
      required: true,      // ✅ required
      index: true,
    },
    // ✅ নতুন fields
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    reviewedAt: { type: Date },
    rejectionReason: { type: String },
    note: { type: String },
  },
  { timestamps: true },
);

export default mongoose.model<IBankTransfer>('BankTransfer', schema);