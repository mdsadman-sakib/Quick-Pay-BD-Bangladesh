import mongoose, { Schema } from 'mongoose';
export default mongoose.model('AkashPayment', new Schema({
  userId:        { type: Schema.Types.ObjectId, ref: 'User', index: true },
  customerId:    { type: String, required: true },
  packageName:   { type: String, required: true },
  amount:        { type: Number, required: true },
  status:        { type: String, enum: ['PENDING','COMPLETED','FAILED'], default: 'PENDING' },
  transactionId: { type: String, index: true },
}, { timestamps: true }));