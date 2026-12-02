import mongoose, { Schema } from 'mongoose';
export default mongoose.model('AuditLog', new Schema({
  actorType:    String,
  actorId:      Schema.Types.ObjectId,
  action:       String,
  resourceType: String,
  resourceId:   String,
  before:       Schema.Types.Mixed,
  after:        Schema.Types.Mixed,
  ip:           String,
  userAgent:    String,
}, { timestamps: true }));