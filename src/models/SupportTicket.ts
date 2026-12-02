import mongoose, { Schema } from 'mongoose';
export default mongoose.model('SupportTicket', new Schema({
  userId:         { type: Schema.Types.ObjectId, ref: 'User', index: true },
  subject:        { type: String, required: true },
  category:       { type: String, required: true },
  priority:       { type: String, enum: ['LOW','NORMAL','HIGH','URGENT'], default: 'NORMAL' },
  status:         { type: String, enum: ['OPEN','IN_PROGRESS','RESOLVED','CLOSED'], default: 'OPEN' },
  transactionRef: String,
}, { timestamps: true }));