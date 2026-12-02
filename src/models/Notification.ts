// src/models/Notification.ts
import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  recipientType: 'USER' | 'ADMIN';
  title: string;
  body: string;
  type: string;
  meta?: Record<string, any>;
  read: boolean;
}

const schema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    recipientType: {
      type: String,
      enum: ['USER', 'ADMIN'],
      required: true,
      default: 'USER',
      index: true,
    },
    title: { type: String, required: true },
    body: { type: String, required: true },
    type: { type: String, required: true },
    meta: Schema.Types.Mixed,
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

schema.index({ userId: 1, recipientType: 1, read: -1 });

export default mongoose.model<INotification>('Notification', schema);