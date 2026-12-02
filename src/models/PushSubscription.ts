import mongoose, { Schema, Document, Types } from 'mongoose';

export type PushActorType = 'USER' | 'ADMIN';

export interface IPushSubscription extends Document {
  actorId: Types.ObjectId;
  actorType: PushActorType;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IPushSubscription>(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    actorType: {
      type: String,
      enum: ['USER', 'ADMIN'],
      required: true,
      index: true,
    },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String },
  },
  { timestamps: true },
);

schema.index({ actorType: 1, actorId: 1 });

export default mongoose.model<IPushSubscription>(
  'PushSubscription',
  schema,
);