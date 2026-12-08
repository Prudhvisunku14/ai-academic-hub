// Process-level tests: real MongoDB, real RAG (real embeddings, mock LLM), real API.
// Restarts services to prove persistence, then kills dependencies to prove honest failure.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMongo, startRag, startApi, waitPort, waitHttp, kill, PORTS } from '../stack/services.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const API = `http://127.0.0.1:${PORTS.api}/api`;
const RAG = `http://127.0.0.1:${PORTS.rag}`;
let mongo, rag, api;
after(async () => { await Promise.all([kill(api), kill(rag), kill(mongo)]); });

const j = async (url, opts = {}) => {
  const r = await fetch(url, opts);
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const post = (url, token, data) => j(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(data) });

let token, docId;

test('boot stack, register, upload and query', async () => {
  mongo = startMongo(); await waitPort(PORTS.mongo);
  rag = startRag(); api = startApi();
  await waitHttp(`${RAG}/ready`); await waitHttp(`${API}/ready`);
  const reg = await j(`${API}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `persist${Date.now().toString(36)}`, fullName: 'P Q', password: 'correct-horse-9' }) });
  assert.equal(reg.status, 201);
  token = reg.body.token;
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(path.join(here, '../fixtures/veldrin.pdf'))], { type: 'application/pdf' }), 'veldrin.pdf');
  const up = await j(`${API}/rag/upload`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: fd });
  assert.equal(up.status, 201, JSON.stringify(up.body));
  docId = up.body.documentId;
  const q = await post(`${API}/rag/query`, token, { question: 'How often must operators log a Grellmann check?', documentId: docId });
  assert.equal(q.body.status, 'answered');
  assert.equal(q.body.citations[0].page_number, 3);
});

test('restart BOTH services: indexed document is still answerable (durable, not in-memory)', async () => {
  await Promise.all([kill(api), kill(rag)]);
  rag = startRag(); api = startApi();
  await waitHttp(`${RAG}/ready`); await waitHttp(`${API}/ready`);
  const q = await post(`${API}/rag/query`, token, { question: 'How often must operators log a Grellmann check?', documentId: docId });
  assert.equal(q.status, 200, JSON.stringify(q.body));
  assert.equal(q.body.status, 'answered');
  assert.match(q.body.answer, /38 minutes/);
  assert.equal(q.body.citations[0].page_number, 3);
  const f = await fetch(`${API}/files/${docId}/content`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(f.status, 200, 'stored file survives restart');
});

test('Supabase misconfigured: upload fails loudly (502), readiness 503 — no silent local fallback', async () => {
  await kill(api);
  api = startApi({ STORAGE_DRIVER: 'supabase', SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SECRET_KEY: 'bogus' });
  await waitPort(PORTS.api);
  const ready = await j(`${API}/ready`);
  assert.equal(ready.status, 503);
  assert.equal(ready.body.checks.storage, false);
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(path.join(here, '../fixtures/quill.pdf'))], { type: 'application/pdf' }), 'quill.pdf');
  const up = await j(`${API}/upload`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: fd });
  assert.equal(up.status, 502, JSON.stringify(up.body));
  assert.equal(up.body.code, 'storage_failed');
  await kill(api);
  api = startApi(); await waitHttp(`${API}/ready`);
});

test('RAG service down: API returns 503 rag_unavailable, never a fabricated answer', async () => {
  await kill(rag);
  const q = await post(`${API}/rag/query`, token, { question: 'How often must operators log a Grellmann check?', documentId: docId });
  assert.equal(q.status, 503);
  assert.equal(q.body.code, 'rag_unavailable');
  assert.equal(q.body.answer, undefined);
  assert.equal((await j(`${API}/ready`)).status, 503);
  rag = startRag(); await waitHttp(`${RAG}/ready`);
});

test('MongoDB down: both readiness probes fail; requests fail with 503, nothing is faked', async () => {
  await kill(mongo);
  await new Promise((r) => setTimeout(r, 1500));
  const rr = await j(`${RAG}/ready`);
  assert.equal(rr.status, 503);
  assert.equal(rr.body.checks.mongodb, false);
  const ar = await j(`${API}/ready`);
  assert.equal(ar.status, 503);
  const q = await post(`${API}/rag/query`, token, { question: 'How often must operators log a Grellmann check?', documentId: docId });
  assert.equal(q.status, 503);
  assert.equal(q.body.answer, undefined);
});
