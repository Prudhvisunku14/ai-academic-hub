// Must be imported BEFORE the app so env is configured first.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-0123456789-abcdefghijklmnop';
process.env.INTERNAL_API_TOKEN = 'test-internal-token-0123456789abcdef';
process.env.STORAGE_DRIVER = 'memory';
process.env.BCRYPT_ROUNDS = '4';
process.env.MAX_UPLOAD_MB = '1';
process.env.RAG_SERVICE_URL = 'http://127.0.0.1:47831';
process.env.GEMINI_API_KEY = 'test-key';
process.env.CLIENT_URL = 'http://localhost:5173,https://app.example.com';

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const here = path.dirname(fileURLToPath(import.meta.url));
export const fixture = (name) => fs.readFileSync(path.join(here, 'fixtures', name));

/** A tiny fake RAG service that records every request and answers with a programmable handler. */
export const startRagStub = async () => {
  const calls = [];
  const stub = { calls, handler: null, ready: true };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      const call = { method: req.method, url: req.url, headers: req.headers, raw, json: null };
      try { call.json = JSON.parse(raw.toString()); } catch { /* multipart */ }
      calls.push(call);
      const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
      if (req.url === '/ready') return send(stub.ready ? 200 : 503, { status: stub.ready ? 'ready' : 'degraded' });
      if (stub.handler) {
        const out = stub.handler(call);
        if (out) return send(out.status ?? 200, out.body);
      }
      return send(200, defaults(call));
    });
  });
  await new Promise((r) => server.listen(47831, '127.0.0.1', r));
  stub.url = `http://127.0.0.1:${server.address().port}`;
  stub.close = () => new Promise((r) => server.close(r));
  return stub;
};

const defaults = (call) => {
  if (call.url === '/ingest/pdf') return { document_id: 'x', status: 'ready', chunk_count: 6, page_count: 6, embedding_model: 'm' };
  if (call.url === '/query') return {
    answer: 'The core runs at 4172 kelvin.', status: 'answered', mode: 'document_grounded', grounded: true,
    citations: [{ chunk_id: 'c', document_id: call.json.document_id, document_title: 't', page_number: 1, quote: 'q', verified: true }],
    retrieval: { retrieved: [{ chunk_id: 'c', page_number: 1, score: 0.7 }] },
    generation: { status: 'ok', model: 'fake', fallback_used: false }, fallback_used: false,
  };
  if (call.url === '/generate-quiz') return { status: 'ok', requested: call.json.count, returned: call.json.count,
    quizzes: Array.from({ length: call.json.count }, (_, i) => ({ question: `Q${i}`, options: ['a', 'b', 'c', 'd'], correctAnswer: i % 4, explanation: 'e', topic: 't', source: { page_number: 1 } })) };
  if (call.url === '/generate-flashcards') return { status: 'ok', requested: call.json.count, returned: call.json.count,
    flashcards: Array.from({ length: call.json.count }, (_, i) => ({ question: `F${i}`, answer: `A${i}`, category: 'c', source: { page_number: 1 } })) };
  if (call.url === '/summarize') return { status: 'ok', short_summary: 's', detailed_notes: ['n'], important_exam_points: ['e'] };
  if (call.method === 'DELETE') return { deleted: true };
  return {};
};

export const startDb = async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'test' });
  return mongod;
};

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });
