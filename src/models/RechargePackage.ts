// 📁 src/models/RechargePackage.ts
import mongoose, { Schema } from 'mongoose';

const RechargePackageSchema = new Schema({
  operator: {
    type: String,
    required: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
  },
  amount: {
    type: Number,
    required: true,
    // taka (৳50 = 50)
  },
  validity: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: ['PREPAID', 'POSTPAID', 'BOTH'],
    default: 'PREPAID',
  },
  description: {
    type: String,
  },
  enabled: {
    type: Boolean,
    default: true,
    index: true,
  },
}, { timestamps: true });

export default mongoose.model('RechargePackage', RechargePackageSchema);