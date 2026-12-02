import mongoose, { Schema, Document } from 'mongoose';

export interface INotice extends Document {
  key: string;
  text: string;
  label: string;
  group: string;
  enabled: boolean;
  order: number;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<INotice>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    text: { type: String, required: true },
    label: { type: String, required: true },
    group: { type: String, default: 'general' },
    enabled: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

// ✅ OverwriteModelError fix — model আগেই compile হলে reuse করো
const Notice =
  (mongoose.models.Notice as mongoose.Model<INotice>) ||
  mongoose.model<INotice>('Notice', schema);

export default Notice;