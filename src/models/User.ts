// src/models/User.ts
import mongoose, { Schema, Document } from 'mongoose';
import { USER_STATUS, UserStatus } from '../config/constants';

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy?: number;
  capturedAt?: Date;
}

export interface IUser extends Document {
  fullName: string;
  phone: string;
  email?: string;
  passwordHash: string;
  transactionPinHash: string;
  profileImage?: string;
  userId: string;
  division?: string;
  status: UserStatus;
  kycStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

  // ✅ block/suspend
  blockedReason?: string;
  suspendedUntil?: Date;

  // ✅ reversible admin promotion
  isPromotedToAdmin: boolean;
  promotedAdminId?: mongoose.Types.ObjectId | null;
  previousUserSnapshot?: Record<string, any> | null;

  // 🎁 Gift Box / Reward Point
  rewardPoints: number;

  loginAttempts: number;
  lockedUntil?: Date;
  pinAttempts: number;
  pinLockedUntil?: Date;
  location?: GeoPoint;
  registerLocation?: GeoPoint;

  // ✅ Reset codes
  passwordResetCode?: string;
  passwordResetExpires?: Date;
  pinResetCode?: string;
  pinResetExpires?: Date;
}

const geoPointSchema = new Schema<GeoPoint>(
  {
    lat: { type: Number },
    lng: { type: Number },
    accuracy: { type: Number },
    capturedAt: { type: Date },
  },
  { _id: false },
);

const schema = new Schema<IUser>(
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
    transactionPinHash: { type: String, required: true, select: false },

    profileImage: String,
    userId: { type: String, unique: true, index: true },
    division: {
      type: String,
      enum: [
        'Dhaka', 'Chattogram', 'Rajshahi', 'Khulna',
        'Barishal', 'Sylhet', 'Rangpur', 'Mymensingh',
      ],
      required: true,
    },
    status: { type: String, enum: USER_STATUS, default: 'PENDING', index: true },
    kycStatus: {
      type: String,
      enum: ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED'],
      default: 'UNVERIFIED',
    },

    blockedReason: { type: String },
    suspendedUntil: { type: Date },

    isPromotedToAdmin: { type: Boolean, default: false, index: true },
    promotedAdminId: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
      index: true,
    },
    previousUserSnapshot: { type: Schema.Types.Mixed, default: null },

    rewardPoints: { type: Number, default: 0, min: 0, index: true },

    loginAttempts: { type: Number, default: 0 },
    lockedUntil: Date,
    pinAttempts: { type: Number, default: 0 },
    pinLockedUntil: Date,
    location: geoPointSchema,
    registerLocation: geoPointSchema,

    // ✅ Reset codes
    passwordResetCode: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    pinResetCode: { type: String, select: false },
    pinResetExpires: { type: Date, select: false },
  },
  { timestamps: true },
);

// ✅ userId auto-generate
schema.pre('save', async function (next) {
  if (!this.userId) {
    this.userId =
      'U' +
      Date.now().toString(36).toUpperCase().slice(-6) +
      Math.random().toString(36).slice(2, 4).toUpperCase();
  }
  next();
});

// ✅ FIXED: Safety guard — শুধু explicit empty set করলে fail করবে
schema.pre('save', function (next) {
  if (!this.isNew) {
    // passwordHash modify হচ্ছে কিন্তু empty/undefined → fail
    if (this.isModified('passwordHash')) {
      if (
        this.passwordHash === undefined ||
        this.passwordHash === null ||
        this.passwordHash === ''
      ) {
        return next(new Error('Password cannot be empty or undefined'));
      }
    }

    // transactionPinHash modify হচ্ছে কিন্তু empty/undefined → fail
    if (this.isModified('transactionPinHash')) {
      if (
        this.transactionPinHash === undefined ||
        this.transactionPinHash === null ||
        this.transactionPinHash === ''
      ) {
        return next(new Error('Transaction PIN cannot be empty or undefined'));
      }
    }
  }
  next();
});

export default mongoose.model<IUser>('User', schema);