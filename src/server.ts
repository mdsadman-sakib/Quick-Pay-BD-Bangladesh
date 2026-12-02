import app from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { startCleanupJob } from './jobs/cleanup';
import { startExpiryJob } from './jobs/expiry';

let isConnected = false;
let initPromise: Promise<void> | null = null;

async function initialize() {
  if (isConnected) return;
  await connectDB();
  isConnected = true;
  try {
    startCleanupJob();
    startExpiryJob();
    console.log('[init] Background jobs started');
  } catch (e: any) {
    console.warn('[init] Jobs failed:', e?.message);
  }
}

if (!initPromise) {
  initPromise = initialize().catch((e) => {
    console.error('[init] Initialization failed:', e?.message);
  });
}

// ✅ Local dev-এ listen, Vercel-এ না
if (env.NODE_ENV !== 'production') {
  initPromise.then(() => {
    app.listen(env.PORT, () => {
      console.log(`🚀 QuickPayBD backend on :${env.PORT}`);
    });
  });
}

// ✅ Vercel-এর জন্য export
export default app;