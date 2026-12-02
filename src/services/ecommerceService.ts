import mongoose from 'mongoose';
import Wallet from '../models/Wallet';
import Transaction from '../models/Transaction';
import Product from '../models/Product';
import Order from '../models/Order';
import { AppError } from '../utils/AppError';
import { txId } from '../utils/ids';
import { postLedger } from './ledgerService';
import { verifyTransactionPin } from './authService';
import { assertServiceEnabled } from './serviceToggleService';


export const placeOrder = async (userId: string, input: {
  items: { productId: string; qty: number }[]; pin: string;
}) => {
  await assertServiceEnabled('ECOMMERCE');
  await verifyTransactionPin(userId, input.pin);

  const ids = input.items.map(i => i.productId);
  const products = await Product.find({ _id: { $in: ids }, enabled: true });
  if (products.length !== ids.length) throw new AppError('One or more products unavailable', 400);

  let total = 0;
  const orderItems = input.items.map(i => {
    const p = products.find(x => String(x._id) === i.productId)!;
    if (p.stock < i.qty) throw new AppError(`Out of stock: ${p.name}`, 400);
    total += p.price * i.qty;
    return { productId: p._id, qty: i.qty, price: p.price };
  });

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const wallet = await Wallet.findOne({ userId }).session(session);
    if (!wallet) throw new AppError('Wallet missing', 500);
    if (wallet.availableBalance < total) throw new AppError('Insufficient balance', 400);

    const reference = txId();
    await Transaction.create([{
      transactionId: reference, type: 'ECOMMERCE', status: 'COMPLETED',
      amount: total, senderId: userId, description: 'E-commerce order',
    }], { session });
    await postLedger(session, {
      walletId: wallet._id as any, userId: userId as any,
      transactionRef: reference, direction: 'DEBIT', amount: total,
      reference: `Order:${reference}`,
    });
    await Order.create([{
      userId, items: orderItems, total, status: 'PENDING', transactionId: reference,
    }], { session });
    for (const i of input.items) {
      await Product.updateOne({ _id: i.productId }, { $inc: { stock: -i.qty } }).session(session);
    }

    await session.commitTransaction();
    return { reference, total };
  } catch (e) { await session.abortTransaction(); throw e; } finally { session.endSession(); }
};