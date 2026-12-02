import mongoose, { Schema } from 'mongoose';
export default mongoose.model('Permission', new Schema({
  key: { type: String, required: true, unique: true },
  description: String,
}, { timestamps: true }));