// 📁 src/models/Recharge.ts
import mongoose, { Schema } from 'mongoose';

const RechargeSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    index: true,
    required: true,
  },
  operator: {
    type: String,
    required: true,
    index: true,
  },
  mobile: {
    type: String,
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: ['PREPAID', 'POSTPAID'],
    required: true,
    default: 'PREPAID',
  },
  amount: {
    type: Number,
    required: true,
    // paisa (৳50 = 5000)
  },
  status: {
    type: String,
    enum: ['PENDING', 'COMPLETED', 'FAILED', 'REVERSED'],
    default: 'PENDING',
    index: true,
  },
  transactionId: {
    type: String,
    index: true,
  },
}, { timestamps: true });

export default mongoose.model('Recharge', RechargeSchema);