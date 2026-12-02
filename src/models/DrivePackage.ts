import mongoose, { Schema } from 'mongoose';
export default mongoose.model('DrivePackage', new Schema({
  operator: { type: String, required: true },
  name:     { type: String, required: true },
  price:    { type: Number, required: true },
  validity: { type: String, required: true },
  enabled:  { type: Boolean, default: true },
}, { timestamps: true }));