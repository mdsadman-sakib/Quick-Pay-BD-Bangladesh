import mongoose, { Schema, Document } from 'mongoose';

export interface ILedgerEntry extends Document {
  walletId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  transactionRef: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  reference: string;
  metadata?: Record<string, any>;
}

const schema = new Schema<ILedgerEntry>({
  walletId:       { type: Schema.Types.ObjectId, ref: 'Wallet', required: true, index: true },
  userId:         { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  transactionRef: { type: String, required: true, index: true },
  direction:      { type: String, enum: ['DEBIT','CREDIT'], required: true },
  amount:         { type: Number, required: true },
  balanceBefore:  { type: Number, required: true },
  balanceAfter:   { type: Number, required: true },
  reference:      { type: String, required: true },
  metadata:       Schema.Types.Mixed,
}, { timestamps: true, versionKey: false });

schema.pre('findOneAndUpdate', function () { throw new Error('Ledger entries are immutable'); });
schema.pre('updateOne',         function () { throw new Error('Ledger entries are immutable'); });
schema.pre('updateMany',        function () { throw new Error('Ledger entries are immutable'); });

export default mongoose.model<ILedgerEntry>('LedgerEntry', schema);