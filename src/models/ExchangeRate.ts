import mongoose, { Schema, Document } from 'mongoose';

export interface IExchangeRate extends Document {
  currency: string;
  country: string;
  flag: string;
  buy: number;
  sell: number;
  enabled: boolean;
  order: number;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IExchangeRate>(
  {
    currency: { type: String, required: true, unique: true, uppercase: true, trim: true },
    country: { type: String, default: '' },
    flag: { type: String, default: '🌍' },
    buy: { type: Number, required: true, default: 0 },
    sell: { type: Number, required: true, default: 0 },
    enabled: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

// ✅ OverwriteModelError fix
const ExchangeRate =
  (mongoose.models.ExchangeRate as mongoose.Model<IExchangeRate>) ||
  mongoose.model<IExchangeRate>('ExchangeRate', schema);

export default ExchangeRate;