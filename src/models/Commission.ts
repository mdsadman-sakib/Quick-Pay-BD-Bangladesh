import mongoose, { Schema } from 'mongoose';
export default mongoose.model('Commission', new Schema({
  service:      { type: String, required: true, index: true },
  userSpecific: { type: Schema.Types.ObjectId, ref: 'User' },
  type:         { type: String, enum: ['FIXED','PERCENTAGE','PER_THOUSAND'], required: true },
  value:        { type: Number, required: true },
  feeType:      { type: String, enum: ['FIXED','PERCENTAGE','PER_THOUSAND'], required: true },
  feeValue:     { type: Number, default: 0 },
  enabled:      { type: Boolean, default: true },
}, { timestamps: true }));