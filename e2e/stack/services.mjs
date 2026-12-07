import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '../..');
export const PORTS = { mongo: 27099, rag: 8001, api: 9050, web: 5173 };
export const INTERNAL = 'e2e-internal-token-0123456789abcdef';
const py = process.env.RAG_PYTHON || path.join(root, 'rag-service', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const mongoUri = `mongodb://127.0.0.1:${PORTS.mongo}/e2e`;

export const waitPort = (port, timeout = 180000) => new Promise((resolve, reject) => {
  const t0 = Date.now();
  const tick = () => {
    const s = net.connect(port, '127.0.0.1');
    s.on('connect', () => { s.destroy(); resolve(); });
    s.on('error', () => { s.destroy(); Date.now() - t0 > timeout ? reject(new Error(`port ${port} not up`)) : setTimeout(tick, 500); });
  };
  tick();
});
export const waitHttp = async (url, timeout = 240000) => {
  const t0 = Date.now();
  for (;;) {
    try { const r = await fetch(url); if (r.ok) return; } catch { /* retry */ }
    if (Date.now() - t0 > timeout) throw new Error(`${url} not ready`);
    await new Promise((r) => setTimeout(r, 1000));
  }
};

const run = (cmd, args, cwd, env, name) => {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], shell: false });
  p.on('error', (e) => console.error(`[${name}] spawn error`, e));
  if (process.env.E2E_VERBOSE) { p.stdout.on('data', (d) => process.stdout.write(`[${name}] ${d}`)); p.stderr.on('data', (d) => process.stderr.write(`[${name}] ${d}`)); }
  else { p.stdout.resume(); p.stderr.resume(); }
  return p;
};
export const kill = (p) => new Promise((res) => {
  if (!p || p.exitCode !== null) return res();
  p.once('exit', () => res());
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F']); else p.kill('SIGKILL');
});

export const startMongo = () => run(process.execPath, [path.join(here, 'mongo.mjs')], here, {}, 'mongo');
export const startRag = (extra = {}) => run(py, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', String(PORTS.rag)], path.join(root, 'rag-service'), {
  ENVIRONMENT: 'test', LLM_PROVIDER: 'mock', INTERNAL_API_TOKEN: INTERNAL, MONGODB_URI: mongoUri, GEMINI_API_KEY: 'unused', ...extra }, 'rag');
export const startApi = (extra = {}) => {
  const storage = path.join(root, 'e2e', '.storage');
  fs.mkdirSync(storage, { recursive: true });
  return run(process.execPath, ['src/server.js'], path.join(root, 'backend'), {
    NODE_ENV: 'development', PORT: String(PORTS.api), MONGODB_URI: mongoUri, CLIENT_URL: `http://localhost:${PORTS.web}`,
    JWT_SECRET: 'e2e-jwt-secret-0123456789-abcdefghijklmnopqrstuv', INTERNAL_API_TOKEN: INTERNAL, RAG_SERVICE_URL: `http://127.0.0.1:${PORTS.rag}`,
    STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: storage, GEMINI_API_KEY: '', BCRYPT_ROUNDS: '4', ...extra }, 'api');
};
export const startWeb = () => run(process.execPath, [path.join(root, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORTS.web), '--strictPort', '--host', '127.0.0.1'],
  path.join(root, 'frontend'), { VITE_API_BASE_URL: `http://localhost:${PORTS.api}/api` }, 'web');
