import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import resourceRoutes from './routes/resource.routes.js';
import aiRoutes from './routes/ai.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import fileRoutes from './routes/file.routes.js';
import ragRoutes from './routes/rag.routes.js';
import authRoutes from './routes/auth.routes.js';
import { errorHandler } from './middleware/error.middleware.js';
import { notFound } from './middleware/notFound.middleware.js';
import { dbRequired } from './middleware/dbRequired.middleware.js';
import { requireAuth } from './middleware/auth.middleware.js';
import { env } from './config/env.js';
import { storageHealth } from './services/storage.service.js';
import { ragReady } from './services/ragClient.js';

const app = express();
app.set('trust proxy', env.trustProxy);
app.disable('x-powered-by');

const allowedOrigins = env.clientUrl.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin(origin, cb) {
      // Non-browser clients (curl, server-to-server, health checks) send no Origin header.
      if (!origin || allowedOrigins.includes('*') && !env.isProd || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }),
);
// JSON bodies are small now: files travel as multipart through multer (size-limited), not base64.
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  limit: env.nodeEnv === 'test' ? 100000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please slow down.' },
}));

// ── Health ────────────────────────────────────────────────
// Liveness: the process is up. Always cheap, never touches dependencies.
app.get('/api/health', (_req, res) => {
  res.status(200).json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

// Readiness: reports (and fails with 503) when an essential dependency is down.
app.get('/api/ready', async (_req, res) => {
  const mongoOk = mongoose.connection.readyState === 1;
  const [storage, rag] = await Promise.all([storageHealth(), ragReady()]);
  // Essential dependencies: without any of these core features break.
  const checks = { mongodb: mongoOk, storage: storage.ok, rag_service: rag.ok };
  const ok = Object.values(checks).every(Boolean);
  res.status(ok ? 200 : 503).json({
    success: ok,
    status: ok ? 'ready' : 'degraded',
    checks,
    // Non-essential: Gemini in the API only powers auto-tagging, which degrades to labelled keyword tags.
    optional: { gemini_configured: Boolean(env.geminiApiKey) },
    details: { storage, rag: rag.detail || { error: rag.error } },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', dbRequired, authRoutes);
app.use('/api/resources', requireAuthChain(), resourceRoutes);
app.use('/api/ai', requireAuthChain(), aiRoutes);
app.use('/api/upload', requireAuthChain(), uploadRoutes);
app.use('/api/files', requireAuthChain(), fileRoutes);
app.use('/api', requireAuthChain(), ragRoutes);

function requireAuthChain() {
  return [dbRequired, requireAuth];
}

app.use(notFound);
app.use(errorHandler);

export default app;
