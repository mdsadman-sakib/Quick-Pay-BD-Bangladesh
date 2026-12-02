import mongoose, { Schema } from 'mongoose';
export default mongoose.model('Banner', new Schema({
  title:    { type: String, required: true },
  imageUrl: { type: String, required: true },
  linkUrl:  String,
  order:    { type: Number, default: 0 },
  popup:    { type: Boolean, default: false },
  enabled:  { type: Boolean, default: true },
}, { timestamps: true }));