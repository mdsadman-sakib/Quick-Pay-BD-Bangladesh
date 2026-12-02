import mongoose, { Schema, Document } from 'mongoose';

export interface ISupportSettings extends Document {
  whatsapp: string;
  phone: string;
  email: string;
  telegram: string;
  updatedBy?: mongoose.Types.ObjectId;
  updatedAt: Date;
}

const schema = new Schema<ISupportSettings>(
  {
    whatsapp: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    telegram: { type: String, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

export default mongoose.model<ISupportSettings>('SupportSettings', schema);