
import mongoose, { Schema } from 'mongoose';
import { BILL_CATEGORIES } from '../config/constants';

export default mongoose.model('BillPayment', new Schema({
  userId:        { type: Schema.Types.ObjectId, ref: 'User', index: true },
  category:      { type: String, enum: BILL_CATEGORIES, required: true },
  accountNumber: { type: String, required: true },
  amount:        { type: Number, required: true },
  status:        { type: String, enum: ['PENDING','COMPLETED','FAILED'], default: 'PENDING' },
  transactionId: { type: String, index: true },
}, { timestamps: true }));