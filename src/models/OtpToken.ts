// src/models/OtpToken.ts
import mongoose, { Schema, Document } from 'mongoose';

export type OtpPurpose =
  | 'RESET_PIN'
  | 'RESET_PASSWORD'
  | 'VERIFY_PHONE'
  | 'VERIFY_EMAIL';

export interface IOtpToken extends Document {
  email: string;
  codeHash: string;
  purpose: OtpPurpose;
  attempts: number;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IOtpToken>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    codeHash: { type: String, required: true, select: false },
    purpose: {
      type: String,
      enum: ['RESET_PIN', 'RESET_PASSWORD', 'VERIFY_PHONE', 'VERIFY_EMAIL'],
      required: true,
      index: true,
    },
    attempts: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
  },
  { timestamps: true },
);

schema.index({ email: 1, purpose: 1, consumedAt: 1, expiresAt: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<IOtpToken>('OtpToken', schema);