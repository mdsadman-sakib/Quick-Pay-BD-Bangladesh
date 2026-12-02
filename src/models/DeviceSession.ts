import mongoose, { Schema } from 'mongoose';
export default mongoose.model('DeviceSession', new Schema({
  actorType:        { type: String, enum: ['USER','ADMIN'], required: true },
  actorId:          { type: Schema.Types.ObjectId, required: true, index: true },
  refreshTokenHash: { type: String, required: true, index: true },
  deviceName:       String,
  ip:               String,
  userAgent:        String,
  expiresAt:        { type: Date, required: true },
  revoked:          { type: Boolean, default: false },
}, { timestamps: true }));