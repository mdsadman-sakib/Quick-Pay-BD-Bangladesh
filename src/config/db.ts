import mongoose from 'mongoose';
import { env } from './env';

export const connectDB = async () => {
  try {
    mongoose.set('strictQuery', true);
    
    // ✅ EI LINE TA ADD KORO (Eta index auto-create kora bondho kore dibe)
    mongoose.set('autoIndex', false);

    const conn = await mongoose.connect(env.MONGODB_URI);
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (err) {
    console.error('❌ MongoDB Error:', err);
    process.exit(1);
  }
};