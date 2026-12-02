import mongoose, { Schema } from 'mongoose';
export default mongoose.model('Product', new Schema({
  name:    { type: String, required: true },
  images:  [String],
  price:   { type: Number, required: true },
  stock:   { type: Number, default: 0 },
  enabled: { type: Boolean, default: true },
}, { timestamps: true }));