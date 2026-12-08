import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT) || 9050,
  mongoUri: process.env.MONGODB_URI || '',
  // Comma separated list of allowed browser origins. '*' is rejected in production.
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 12,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-flash-latest',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || '',
  supabaseBucket: process.env.SUPABASE_BUCKET || 'academic-hub-private',
  // supabase (default) | local (development only) | memory (tests only)
  storageDriver: process.env.STORAGE_DRIVER || 'supabase',
  localStorageDir: process.env.LOCAL_STORAGE_DIR || 'uploads',
  ragServiceUrl: (process.env.RAG_SERVICE_URL || 'http://localhost:8001').replace(/\/+$/, ''),
  internalApiToken: process.env.INTERNAL_API_TOKEN || '',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 20,
  // Must exceed the RAG service's INGEST_BUDGET_SECONDS (default 240 s) so the RAG side always
  // decides first and never indexes a document after the API has given up on it.
  ragIngestTimeoutMs: Number(process.env.RAG_INGEST_TIMEOUT_MS) || 300000,
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : isProd ? 1 : 0,
};

/** Returns a list of configuration problems. In production any problem is fatal. */
export const validateEnv = (e = env) => {
  const problems = [];
  if (!e.mongoUri) problems.push('MONGODB_URI is not set');
  if (!e.jwtSecret || e.jwtSecret.length < 32) problems.push('JWT_SECRET must be set and at least 32 characters');
  if (e.isProd) {
    if (e.clientUrl.split(',').some((o) => o.trim() === '*')) problems.push('CLIENT_URL must not be "*" in production');
    if (!e.internalApiToken || e.internalApiToken.length < 24) problems.push('INTERNAL_API_TOKEN must be set (>= 24 chars)');
    if (!e.ragServiceUrl || /localhost|127\.0\.0\.1/.test(e.ragServiceUrl)) problems.push('RAG_SERVICE_URL must point at the deployed RAG service');
    if (e.storageDriver !== 'supabase') problems.push('STORAGE_DRIVER must be "supabase" in production');
    if (!e.supabaseUrl || !e.supabaseSecretKey) problems.push('SUPABASE_URL and SUPABASE_SECRET_KEY are required in production');
    if (!e.geminiApiKey) problems.push('GEMINI_API_KEY is not set');
  }
  return problems;
};
