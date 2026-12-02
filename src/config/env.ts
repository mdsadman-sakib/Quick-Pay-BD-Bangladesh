import 'dotenv/config';

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 5000),
  MONGODB_URI:
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    'mongodb://127.0.0.1:27017/quickpaybd',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'dev-access',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'dev-refresh',
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || '15m',
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || '',
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '',
  VAPID_EMAIL: process.env.VAPID_EMAIL || 'mailto:admin@quickpaybd.com',

  // ✅ NEW: SMTP config (space stripped)
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
  SMTP_PORT: Number(process.env.SMTP_PORT || 587),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: (process.env.SMTP_PASS || '').replace(/\s+/g, ''), // ✅ space auto-strip
} as const;

// ✅ Startup log (optional, dev mode)
if (env.NODE_ENV !== 'production') {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('⚙️  [env] Config loaded:');
  console.log('   NODE_ENV:', env.NODE_ENV);
  console.log('   PORT:', env.PORT);
  console.log('   MONGODB_URI:', env.MONGODB_URI.slice(0, 40) + '...');
  console.log('   SMTP_HOST:', env.SMTP_HOST);
  console.log('   SMTP_PORT:', env.SMTP_PORT);
  console.log('   SMTP_USER:', env.SMTP_USER || '❌ NOT SET');
  console.log(
    '   SMTP_PASS:',
    env.SMTP_PASS ? `✅ SET (${env.SMTP_PASS.length} chars)` : '❌ NOT SET',
  );
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}