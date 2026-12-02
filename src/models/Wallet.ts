import mongoose, { Schema, Document } from 'mongoose';

export interface IWallet extends Document {
  userId: mongoose.Types.ObjectId;
  walletId: string;
  availableBalance: number;
  pendingBalance: number;
  frozenBalance: number;
  status: 'ACTIVE' | 'FROZEN';
  currency: string;
}

const schema = new Schema<IWallet>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  walletId: { type: String, required: true, unique: true },
  availableBalance: { type: Number, default: 0, min: 0 },
  pendingBalance:   { type: Number, default: 0, min: 0 },
  frozenBalance:    { type: Number, default: 0, min: 0 },
  status:   { type: String, enum: ['ACTIVE','FROZEN'], default: 'ACTIVE' },
  currency: { type: String, default: 'BDT' },
}, { timestamps: true });

export default mongoose.model<IWallet>('Wallet', schema);