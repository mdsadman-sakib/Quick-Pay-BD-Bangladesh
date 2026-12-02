import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import hpp from 'hpp';
import { env } from './config/env';
import routes from './routes';
import { errorHandler } from './middlewares/errorHandler';
import { globalLimiter } from './middlewares/rateLimit';

const app = express();

// Vercel proxy এর পিছনে থাকার কারণে trust proxy সেট করা জরুরি
app.set('trust proxy', 1);

// ─────────────────────────────────────────────────────────────
// 1. Allowed origins
// ─────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  env.CLIENT_URL,
].filter(Boolean) as string[];

const normalize = (s: string) => s.replace(/\/+$/, '');
const ALLOWED = new Set(ALLOWED_ORIGINS.map(normalize));

// Vercel preview ডোমেইন (quickpaybd-admin-xxxx.vercel.app)
const VERCEL_PREVIEW = /^https:\/\/quickpaybd-admin-[a-zA-Z0-9-]+\.vercel\.app$/;

const isAllowed = (origin: string) =>
  ALLOWED.has(normalize(origin)) || VERCEL_PREVIEW.test(origin);

if (env.NODE_ENV !== 'production') {
  console.log('🔓 CORS allowed origins:', [...ALLOWED]);
}

// ─────────────────────────────────────────────────────────────
// 2. CORS — runs first
// ─────────────────────────────────────────────────────────────
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (isAllowed(origin)) return cb(null, true);
      if (env.NODE_ENV !== 'production') {
        console.warn(`❌ CORS blocked origin: ${origin}`);
      }
      return cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Pin-Token',
      'Idempotency-Key',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    exposedHeaders: ['Set-Cookie', 'X-Total-Count'],
    maxAge: 86400,
    optionsSuccessStatus: 204,
  }),
);

// ─────────────────────────────────────────────────────────────
// 3. Vercel-compatible preflight (Express 4 & 5 safe)
//    NOTE: '*' Express 5-এ crash করে, তাই regex ব্যবহার
// ─────────────────────────────────────────────────────────────
app.options(/.*/, (req, res) => {
  const origin = req.headers.origin;

  if (origin && isAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,X-Pin-Token,Idempotency-Key,Accept,Origin,X-Requested-With',
    );
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('Vary', 'Origin');
  }

  res.status(204).end();
});

// ─────────────────────────────────────────────────────────────
// 4. Helmet — CORS-friendly
// ─────────────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: false,
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: false,
  }),
);

// ─────────────────────────────────────────────────────────────
// 5. Body parsers + common middleware
// ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

app.use(hpp());

// ─────────────────────────────────────────────────────────────
// 6. Rate limiter
//    NOTE: preflight (OPTIONS) কে rate-limit থেকে বাদ দিছি
// ─────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  return globalLimiter(req, res, next);
});

// ─────────────────────────────────────────────────────────────
// 7. Health check
// ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) =>
  res.json({
    success: true,
    status: 'ok',
    env: env.NODE_ENV,
    allowedOrigins: [...ALLOWED],
  }),
);

// ─────────────────────────────────────────────────────────────
// 8. API routes
// ─────────────────────────────────────────────────────────────
app.use('/api/v1', routes);

// ─────────────────────────────────────────────────────────────
// 9. 404
// ─────────────────────────────────────────────────────────────
app.use((req, res) =>
  res.status(404).json({
    success: false,
    message: `Not found: ${req.method} ${req.originalUrl}`,
    hint: 'Check route method and path',
  }),
);

// ─────────────────────────────────────────────────────────────
// 10. Error handler
// ─────────────────────────────────────────────────────────────
app.use(errorHandler);

// ✅ Export app — Vercel HTTP handler
export default app;