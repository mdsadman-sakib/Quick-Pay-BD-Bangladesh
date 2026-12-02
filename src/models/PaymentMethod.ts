import mongoose, { Schema } from 'mongoose';
export default mongoose.model('PaymentMethod', new Schema({
  name:    { type: String, required: true, unique: true },
  type:    { type: String, enum: ['MOBILE_BANKING','BANK','CARD','MANUAL'], required: true },
  enabled: { type: Boolean, default: true },
  config:  Schema.Types.Mixed,
}, { timestamps: true }));