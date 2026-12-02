import mongoose, { Schema, Document } from 'mongoose';

export interface ISendMoney extends Document {
  senderId: mongoose.Types.ObjectId;
  receiverId: mongoose.Types.ObjectId;
  amount: number; fee: number; commission: number;
  reference: string;
  status: 'COMPLETED' | 'FAILED' | 'REVERSED';
}

const schema = new Schema<ISendMoney>({
  senderId:   { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  receiverId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  amount:     { type: Number, required: true },
  fee:        { type: Number, default: 0 },
  commission: { type: Number, default: 0 },
  reference:  { type: String, required: true, unique: true },
  status:     { type: String, enum: ['COMPLETED','FAILED','REVERSED'], default: 'COMPLETED' },
}, { timestamps: true });

schema.index({ senderId: 1, createdAt: -1 });
export default mongoose.model<ISendMoney>('SendMoney', schema);