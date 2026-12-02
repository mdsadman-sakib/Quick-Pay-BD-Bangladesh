
import mongoose, { Schema } from 'mongoose';
import { SERVICES } from '../config/constants';

export default mongoose.model('Service', new Schema({
  key:     { type: String, enum: SERVICES, required: true, unique: true },
  name:    { type: String, required: true },
  enabled: { type: Boolean, default: true },
  config:  Schema.Types.Mixed,
}, { timestamps: true }));