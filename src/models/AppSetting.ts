import mongoose, { Schema } from 'mongoose';
export default mongoose.model('AppSetting', new Schema({
  key:   { type: String, required: true, unique: true },
  value: Schema.Types.Mixed,
}, { timestamps: true }));