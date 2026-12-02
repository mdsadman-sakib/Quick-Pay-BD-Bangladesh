import mongoose, { Schema } from 'mongoose';
export default mongoose.model('Order', new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  items: [{
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    qty:   Number,
    price: Number,
  }],
  total:         { type: Number, required: true },
  status:        { type: String, enum: ['PENDING','SHIPPED','DELIVERED','CANCELLED'], default: 'PENDING' },
  transactionId: { type: String, index: true },
}, { timestamps: true }));