import mongoose, { Schema } from 'mongoose';
export default mongoose.model('SupportMessage', new Schema({
  ticketId:  { type: Schema.Types.ObjectId, ref: 'SupportTicket', index: true },
  senderType: { type: String, enum: ['USER','ADMIN'], required: true },
  senderId:   { type: Schema.Types.ObjectId, required: true },
  body:       { type: String, required: true },
}, { timestamps: true }));