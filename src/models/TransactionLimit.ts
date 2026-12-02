import mongoose, { Schema } from 'mongoose';

const schema = new Schema({
  scope:   { type: String, enum: ['GLOBAL','USER','SERVICE','ACCOUNT'], default: 'GLOBAL', index: true },
  userId:  { type: Schema.Types.ObjectId, ref: 'User', index: true },
  service: { type: String, index: true },
  limits: {
    addMoneyMin:   { type: Number, default: 0 },
    addMoneyMax:   { type: Number, default: 0 },
    sendMoneyMin:  { type: Number, default: 0 },
    sendMoneyMax:  { type: Number, default: 0 },
    rechargeMin:   { type: Number, default: 0 },
    rechargeMax:   { type: Number, default: 0 },
    dailyLimit:    { type: Number, default: 0 },
    monthlyLimit:  { type: Number, default: 0 },
    dailyCount:    { type: Number, default: 0 },
    monthlyCount:  { type: Number, default: 0 },
  },
}, { timestamps: true });

export default mongoose.model('TransactionLimit', schema);