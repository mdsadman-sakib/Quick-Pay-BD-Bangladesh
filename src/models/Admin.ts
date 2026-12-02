import mongoose, { Schema, Document } from 'mongoose';

// ✅ constants থেকে রোল নিন, ডুপ্লিকেট করবেন না
import { ADMIN_ROLES, ADMIN_STATUS } from '../config/constants';

export interface IAdmin extends Document {
  fullName: string;
  phone: string;
  email?: string;
  passwordHash: string;
  adminPinHash?: string;
  pinSet: boolean;
  profileImage?: string;
  role: typeof ADMIN_ROLES[number];
  division?: string;
  status: typeof ADMIN_STATUS[number];
  blockedReason?: string;
  suspendedUntil?: Date;
  loginAttempts: number;
  lockedUntil?: Date;
  pinAttempts: number;
  pinLockedUntil?: Date;
  createdBy?: mongoose.Types.ObjectId;

  // ✅ NEW: Reset codes
  passwordResetCode?: string;
  passwordResetExpires?: Date;
  pinResetCode?: string;
  pinResetExpires?: Date;
}

const schema = new Schema<IAdmin>(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, index: true },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      index: true,
      sparse: true,
      unique: true,
    },
    passwordHash: { type: String, required: true, select: false },
    adminPinHash: { type: String, select: false },
    pinSet: { type: Boolean, default: false },
    profileImage: String,

    role: {
      type: String,
      enum: [...ADMIN_ROLES],                     // ✅ সব রোল
      default: 'MANAGER',
    },
    division: { type: String },
    status: {
      type: String,
      enum: [...ADMIN_STATUS],                     // ✅ ACTIVE, INACTIVE, SUSPENDED, BLOCKED
      default: 'ACTIVE',
    },
    blockedReason: String,
    suspendedUntil: Date,
    loginAttempts: { type: Number, default: 0 },
    lockedUntil: Date,
    pinAttempts: { type: Number, default: 0 },
    pinLockedUntil: Date,
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin' },

    // ✅ NEW: Reset codes
    passwordResetCode: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    pinResetCode: { type: String, select: false },
    pinResetExpires: { type: Date, select: false },
  },
  { timestamps: true },
);

export default mongoose.model<IAdmin>('Admin', schema);