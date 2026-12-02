import mongoose, { Schema, Document } from 'mongoose';
import { TX_STATUS, TX_TYPE } from '../config/constants';

export interface ITransaction extends Document {
  transactionId: string;
  type: string;
  status: string;
  amount: number;
  fee: number;
  commission: number;
  senderId?: mongoose.Types.ObjectId;
  receiverId?: mongoose.Types.ObjectId;
  paymentMethod?: string;
  description?: string;
  idempotencyKey?: string;
  metadata?: Record<string, any>;
}

const schema = new Schema<ITransaction>({
  transactionId: { type: String, required: true, unique: true, index: true },
  type: { type: String, enum: TX_TYPE, required: true },
  status: { type: String, enum: TX_STATUS, default: 'PENDING', index: true },
  amount: { type: Number, required: true },
  fee: { type: Number, default: 0 },
  commission: { type: Number, default: 0 },
  senderId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  receiverId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  paymentMethod: String,
  description: String,

  // ✅ Eta unique + sparse thakbe jate error na ashe
  idempotencyKey: { type: String, unique: true, sparse: true },

  metadata: Schema.Types.Mixed,
}, { timestamps: true });

export default mongoose.model<ITransaction>('Transaction', schema);