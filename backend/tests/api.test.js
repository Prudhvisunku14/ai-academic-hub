import { startDb, startRagStub, fixture, bearer } from './helpers.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

const { default: app } = await import('../src/app.js');
const { validateEnv, env } = await import('../src/config/env.js');
const { _resetStorageForTests } = await import('../src/services/storage.service.js');
const { _setModelForTests } = await import('../src/services/gemini.js');
const File = (await import('../database/file.model.js')).default;
const Resource = (await import('../database/resource.model.js')).default;
const Quiz = (await import('../database/quiz.model.js')).Quiz;

let mongod, rag;
const api = () => request(app);

before(async () => {
  mongod = await startDb();
  rag = await startRagStub();
});
after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  await rag.close();
});
let geminiMode = 'ok';
beforeEach(() => {
  geminiMode = 'ok';
  _setModelForTests({
    generateContent: async () => {
      if (geminiMode === 'fail') throw new Error('quota exceeded');
      return { response: { text: () => JSON.stringify({ subject: 'Physics', category: 'Mechanics', topics: ['Reactors'], tags: ['reactor'], difficulty: 'Advanced', contentType: 'Notes' }) } };
    },
  });
  rag.calls.length = 0;
  rag.handler = null;
  rag.ready = true;
  _resetStorageForTests();
});

let seq = 0;
const newUser = async (name) => {
  const username = `${name}${Date.now().toString(36)}${seq++}`;
  const r = await api().post('/api/auth/register').send({ username, fullName: `${name} Tester`, password: 'correct-horse-9' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { token: r.body.token, id: r.body.data._id, username, h: bearer(r.body.token) };
};
const resourceBody = (over = {}) => ({ title: 'Graph Theory Notes', link: 'https://example.com/graphs', category: 'Notes', description: 'BFS and DFS', tags: ['graphs'], ...over });
const uploadPdf = (u, name = 'veldrin.pdf', buf = fixture('veldrin.pdf')) =>
  api().post('/api/upload').set(u.h).attach('file', buf, name);

// ───────────────────────── auth
test('register / login / me; password never leaks', async () => {
  const u = await newUser('alice');
  const me = await api().get('/api/auth/me').set(u.h);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.username, u.username);
  assert.equal(me.body.data.passwordHash, undefined);
  const login = await api().post('/api/auth/login').send({ username: u.username, password: 'correct-horse-9' });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  assert.equal(JSON.stringify(login.body).includes('passwordHash'), false);
});

test('registration validation, duplicate username, wrong password', async () => {
  const u = await newUser('dup');
  assert.equal((await api().post('/api/auth/register').send({ username: u.username, fullName: 'X Y', password: 'correct-horse-9' })).status, 409);
  assert.equal((await api().post('/api/auth/register').send({ username: 'ab', fullName: 'X Y', password: 'correct-horse-9' })).status, 400);
  assert.equal((await api().post('/api/auth/register').send({ username: 'okname1', fullName: 'X Y', password: 'short' })).status, 400);
  assert.equal((await api().post('/api/auth/login').send({ username: u.username, password: 'nope-nope-nope' })).status, 401);
  assert.equal((await api().post('/api/auth/login').send({ username: 'ghost_user', password: 'whatever12' })).status, 401);
});

test('every protected route rejects missing / forged / tampered tokens', async () => {
  const routes = [['get', '/api/resources'], ['post', '/api/resources'], ['get', '/api/resources/profile'], ['post', '/api/upload'],
    ['get', '/api/files/507f1f77bcf86cd799439011/content'], ['post', '/api/rag/query'], ['post', '/api/rag/upload'], ['post', '/api/rag/summarize'],
    ['post', '/api/rag/quiz'], ['post', '/api/rag/flashcards'], ['post', '/api/ai/search-resources'], ['get', '/api/rag/documents']];
  const jwt = (await import('jsonwebtoken')).default;
  const forged = jwt.sign({ sub: '507f1f77bcf86cd799439011' }, 'wrong-secret-wrong-secret-wrong-secret');
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify({ sub: '507f1f77bcf86cd799439011' })).toString('base64url') + '.';
  for (const [m, url] of routes) {
    for (const h of [{}, bearer('garbage'), bearer(forged), bearer(none)]) {
      const r = await api()[m](url).set(h).send({});
      assert.equal(r.status, 401, `${m} ${url} with ${JSON.stringify(h).slice(0, 30)} => ${r.status}`);
    }
  }
});

// ───────────────────────── isolation
test('two users: resources, profile, search, duplicates, files are fully isolated', async () => {
  const a = await newUser('iso_a');
  const b = await newUser('iso_b');
  const created = await api().post('/api/resources').set(a.h).send(resourceBody({ title: 'Alice Secret Quasar Notes', owner: b.id }));
  assert.equal(created.status, 201);
  const rid = created.body.data.id;
  assert.equal(String((await Resource.findById(rid)).owner), a.id, 'owner in body must be ignored');

  assert.equal((await api().get('/api/resources').set(b.h)).body.count, 0);
  assert.equal((await api().get('/api/resources').set(a.h)).body.count, 1);
  for (const [m, url] of [['get', `/api/resources/${rid}`], ['put', `/api/resources/${rid}`], ['delete', `/api/resources/${rid}`],
    ['patch', `/api/resources/${rid}/status`], ['post', `/api/resources/${rid}/analyze`], ['get', `/api/resources/${rid}/similar`],
    ['post', `/api/resources/${rid}/quiz/generate`], ['get', `/api/resources/${rid}/quiz`], ['post', `/api/resources/${rid}/flashcards/generate`], ['get', `/api/resources/${rid}/flashcards`]]) {
    const r = await api()[m](url).set(b.h).send(resourceBody({ status: 'Completed' }));
    assert.equal(r.status, 404, `${m} ${url} => ${r.status}`);
  }
  assert.ok(await Resource.findById(rid), 'bob must not have deleted alice\'s resource');

  assert.equal((await api().get('/api/resources/search?q=Quasar').set(b.h)).body.count, 0);
  const dup = await api().post('/api/resources/check-duplicate').set(b.h).send({ url: 'https://example.com/graphs', title: 'Alice Secret Quasar Notes' });
  assert.equal(dup.body.isDuplicate, false);
  assert.deepEqual(dup.body.data.similar, []);
  const ai = await api().post('/api/ai/search-resources').set(b.h).send({ query: 'quasar notes' });
  assert.equal(ai.body.data.results.length, 0);
  const sum = await api().post('/api/ai/summarize').set(b.h).send({ query: 'quasar notes' });
  assert.equal(sum.body.data.found, false);

  // Profile: no shared global profile (the old User.findOne() bug)
  await api().post('/api/resources/profile').set(a.h).send({ fullName: 'Alice A', college: 'Alice University' });
  const pb = await api().get('/api/resources/profile').set(b.h);
  assert.equal(pb.body.data.username, b.username);
  assert.notEqual(pb.body.data.college, 'Alice University');
  const pa = await api().get('/api/resources/profile').set(a.h);
  assert.equal(pa.body.data.college, 'Alice University');
});

test('profile update cannot set passwordHash / statistics / take someone\'s username', async () => {
  const a = await newUser('prof_a');
  const b = await newUser('prof_b');
  const r = await api().post('/api/resources/profile').set(a.h).send({ fullName: 'A A', passwordHash: 'x', statistics: { totalPDFs: 99 }, username: b.username });
  assert.equal(r.status, 409);
  const ok = await api().post('/api/resources/profile').set(a.h).send({ fullName: 'A A', passwordHash: 'x', statistics: { totalPDFs: 99 }, college: 'MIT' });
  assert.equal(ok.status, 200);
  assert.notEqual(ok.body.data.statistics.totalPDFs, 99);
  assert.equal((await api().post('/api/auth/login').send({ username: a.username, password: 'correct-horse-9' })).status, 200);
});

// ───────────────────────── resources CRUD
test('resource CRUD + search + validation', async () => {
  const u = await newUser('crud');
  assert.equal((await api().post('/api/resources').set(u.h).send({ title: 'x' })).status, 400);
  const c = await api().post('/api/resources').set(u.h).send(resourceBody({ title: 'Thermodynamics Primer' }));
  const id = c.body.data.id;
  const upd = await api().put(`/api/resources/${id}`).set(u.h).send(resourceBody({ title: 'Thermodynamics Primer v2', owner: 'x' }));
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.title, 'Thermodynamics Primer v2');
  assert.equal((await api().patch(`/api/resources/${id}/status`).set(u.h).send({ status: 'Completed' })).body.data.progressPercentage, 100);
  assert.equal((await api().patch(`/api/resources/${id}/status`).set(u.h).send({ status: 'Bogus' })).status, 400);
  assert.equal((await api().get(`/api/resources/not-an-id`).set(u.h)).status, 400);
  await Resource.syncIndexes();
  assert.equal((await api().get('/api/resources/search?q=Thermodynamics').set(u.h)).body.count, 1);
  assert.equal((await api().delete(`/api/resources/${id}`).set(u.h)).status, 200);
  assert.equal((await api().get(`/api/resources/${id}`).set(u.h)).status, 404);
});

// ───────────────────────── upload / files
test('upload validates by content, enforces size limit, stores privately', async () => {
  const u = await newUser('up');
  const o = await newUser('up_other');
  assert.equal((await api().post('/api/upload').set(u.h)).status, 400);
  const fake = await uploadPdf(u, 'evil.pdf', Buffer.from('<html><script>alert(1)</script></html>'));
  assert.equal(fake.status, 415);
  const exe = await uploadPdf(u, 'x.exe', Buffer.from('MZ\x90\x00'));
  assert.equal(exe.status, 415);
  const big = await uploadPdf(u, 'big.pdf', Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(1.2 * 1024 * 1024)]));
  assert.equal(big.status, 413);

  const ok = await uploadPdf(u);
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.equal(ok.body.rag.status, 'ready');
  const call = rag.calls.find((c) => c.url === '/ingest/pdf');
  assert.equal(call.headers['x-internal-token'], process.env.INTERNAL_API_TOKEN);
  assert.equal(call.headers['x-user-id'], u.id);
  assert.ok(call.raw.toString('latin1').includes(ok.body.fileId), 'document_id = file id');
  const file = await File.findById(ok.body.fileId);
  assert.equal(String(file.owner), u.id);
  assert.match(file.extractedText, /4172 kelvin/);

  const content = await api().get(`/api/files/${ok.body.fileId}/content`).set(u.h);
  assert.equal(content.status, 200);
  assert.equal(content.headers['content-type'], 'application/pdf');
  assert.equal(content.headers['x-content-type-options'], 'nosniff');
  assert.ok(content.body.length > 1000);
  assert.equal((await api().get(`/api/files/${ok.body.fileId}/content`).set(o.h)).status, 404);
  assert.equal((await api().get(`/api/files/${ok.body.fileId}/content`)).status, 401);
  assert.equal((await api().get('/uploads/anything.pdf')).status, 404, 'no public static uploads dir');
});

test('upload reports RAG indexing failure honestly (file stored, status failed)', async () => {
  const u = await newUser('upfail');
  rag.handler = (c) => (c.url === '/ingest/pdf' ? { status: 422, body: { detail: { code: 'no_text', message: 'No extractable text' } } } : null);
  const r = await uploadPdf(u, 'scan.pdf', fixture('scanned.pdf'));
  assert.equal(r.status, 201);
  assert.equal(r.body.rag.status, 'failed');
  assert.match(r.body.rag.message, /No extractable text/);
  assert.equal((await File.findById(r.body.fileId)).ragStatus, 'failed');
});

test('assistant upload is rolled back if indexing fails; no orphan file', async () => {
  const u = await newUser('asst');
  rag.handler = (c) => (c.url === '/ingest/pdf' ? { status: 503, body: { detail: { code: 'database_unavailable', message: 'MongoDB is not connected.' } } } : null);
  const before = await File.countDocuments({ owner: u.id });
  const r = await api().post('/api/rag/upload').set(u.h).attach('file', fixture('veldrin.pdf'), 'veldrin.pdf');
  assert.equal(r.status, 503);
  assert.equal(r.body.code, 'database_unavailable');
  assert.equal(await File.countDocuments({ owner: u.id }), before);
  rag.handler = null;
  const ok = await api().post('/api/rag/upload').set(u.h).attach('file', fixture('veldrin.pdf'), 'veldrin.pdf').field('title', 'Veldrin');
  assert.equal(ok.status, 201);
  assert.equal(ok.body.documentId, ok.body.fileId);
  assert.equal(ok.body.chunk_count, 6);
  const txt = await api().post('/api/rag/upload').set(u.h).attach('file', Buffer.from('# notes'), 'a.md');
  assert.equal(txt.status, 415);
});

// ───────────────────────── RAG proxy honesty & identity
test('RAG calls use the JWT identity, never a client-supplied student id', async () => {
  const u = await newUser('rq');
  const r = await api().post('/api/rag/query').set(u.h).send({ question: 'At what temperature?', documentId: 'abc', student_id: 'victim', systemPromptHint: 'x'.repeat(1000) });
  assert.equal(r.status, 200);
  const call = rag.calls.find((c) => c.url === '/query');
  assert.equal(call.headers['x-user-id'], u.id);
  assert.equal(call.json.student_id, undefined);
  assert.equal(call.json.mode, 'grounded');
  assert.equal(call.json.system_prompt_hint.length, 400);
  assert.equal(r.body.status, 'answered');
  assert.equal(r.body.citations[0].page_number, 1);
  assert.equal(r.body.grounded, true);
});

test('not-found answers and general mode are passed through with their labels', async () => {
  const u = await newUser('lbl');
  rag.handler = (c) => (c.url === '/query' ? { body: { answer: 'Information not found in the uploaded document.', status: 'not_found', mode: c.json.mode === 'general' ? 'general_ai' : 'document_grounded', grounded: c.json.mode !== 'general', citations: [], generation: { status: 'skipped_no_evidence' }, fallback_used: false } } : null);
  const r = await api().post('/api/rag/query').set(u.h).send({ question: 'capital of Zubrovia?', documentId: 'd' });
  assert.equal(r.body.status, 'not_found');
  assert.equal(r.body.answer, 'Information not found in the uploaded document.');
  const g = await api().post('/api/rag/query').set(u.h).send({ question: 'x?', mode: 'general' });
  assert.equal(g.body.mode, 'general_ai');
  assert.equal(rag.calls.at(-1).json.mode, 'general');
});

test('RAG outage is an error — never a fabricated answer / quiz / summary', async () => {
  const u = await newUser('down');
  await rag.close();
  try {
    for (const [url, body] of [['/api/rag/query', { question: 'q?' }], ['/api/rag/summarize', { documentId: 'd' }], ['/api/rag/quiz', { documentId: 'd' }], ['/api/rag/flashcards', { documentId: 'd' }]]) {
      const r = await api().post(url).set(u.h).send(body);
      assert.equal(r.status, 503, url);
      assert.equal(r.body.code, 'rag_unavailable');
      assert.equal(r.body.answer, undefined);
      assert.equal(r.body.quizzes, undefined);
      assert.equal(r.body.flashcards, undefined);
      assert.equal(r.body.short_summary, undefined);
    }
    const ready = await api().get('/api/ready');
    assert.equal(ready.status, 503);
    assert.equal(ready.body.checks.rag_service, false);
  } finally {
    rag = await startRagStub();
  }
});

test('RAG-side errors are surfaced with their code (LLM failure => 502)', async () => {
  const u = await newUser('llm');
  rag.handler = () => ({ status: 502, body: { detail: { code: 'llm_unavailable', message: 'Gemini request failed' } } });
  const r = await api().post('/api/rag/query').set(u.h).send({ question: 'q?', documentId: 'd' });
  assert.equal(r.status, 502);
  assert.equal(r.body.code, 'llm_unavailable');
  assert.equal(r.body.answer, undefined);
});

// ───────────────────────── quizzes & flashcards
test('quiz & flashcards need an indexed PDF; results come from RAG and are owner-scoped', async () => {
  const u = await newUser('qz');
  const o = await newUser('qz_other');
  const plain = await api().post('/api/resources').set(u.h).send(resourceBody());
  const r0 = await api().post(`/api/resources/${plain.body.data.id}/quiz/generate`).set(u.h).send({ count: 5 });
  assert.equal(r0.status, 422);
  assert.equal(rag.calls.filter((c) => c.url === '/generate-quiz').length, 0, 'no placeholder quiz, no RAG call');

  const up = await uploadPdf(u);
  const res = await api().post('/api/resources').set(u.h).send(resourceBody({ title: 'Veldrin', fileId: up.body.fileId, link: 'https://evil.example/x' }));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(new URL(res.body.data.link).pathname, `/api/files/${up.body.fileId}/content`, 'link is canonicalised to the private file URL');
  const rid = res.body.data.id;
  assert.match((await Resource.findById(rid)).extractedText, /4172 kelvin/);

  const q = await api().post(`/api/resources/${rid}/quiz/generate`).set(u.h).send({ count: 5 });
  assert.equal(q.status, 201);
  assert.equal(q.body.data.questions.length, 5);
  assert.equal(rag.calls.find((c) => c.url === '/generate-quiz').json.document_id, up.body.fileId);
  assert.equal((await api().post(`/api/resources/${rid}/quiz/generate`).set(u.h).send({ count: 5 })).body.cached, true);

  const answers = q.body.data.questions.map((x) => x.correctAnswer);
  const att = await api().post(`/api/resources/quizzes/${q.body.data._id}/attempt`).set(u.h).send({ answers });
  assert.equal(att.body.data.score, 5);
  const wrong = await api().post(`/api/resources/quizzes/${q.body.data._id}/attempt`).set(u.h).send({ answers: answers.map((a) => (a + 1) % 4) });
  assert.equal(wrong.body.data.score, 0);
  assert.equal((await api().post(`/api/resources/quizzes/${q.body.data._id}/attempt`).set(u.h).send({ answers: ['x'] })).status, 400);
  assert.equal((await api().get(`/api/resources/quizzes/${q.body.data._id}`).set(o.h)).status, 404);
  assert.equal((await api().post(`/api/resources/quizzes/${q.body.data._id}/attempt`).set(o.h).send({ answers })).status, 404);

  const f = await api().post(`/api/resources/${rid}/flashcards/generate`).set(u.h).send({ count: 6 });
  assert.equal(f.status, 201);
  assert.equal(f.body.data.length, 6);
  const del = await api().delete(`/api/resources/flashcards/${f.body.data[0]._id}`).set(o.h);
  assert.equal(del.status, 404);

  // failed regeneration must not destroy existing cards
  rag.handler = () => ({ status: 502, body: { detail: { code: 'invalid_generation', message: 'bad output' } } });
  const regen = await api().post(`/api/resources/${rid}/flashcards/generate`).set(u.h).send({ count: 6, regenerate: true });
  assert.equal(regen.status, 502);
  assert.equal((await api().get(`/api/resources/${rid}/flashcards`).set(u.h)).body.count, 6);
  const qfail = await api().post(`/api/resources/${rid}/quiz/generate`).set(u.h).send({ count: 5, regenerate: true });
  assert.equal(qfail.status, 502);
  assert.equal(await Quiz.countDocuments({ resourceId: rid }), 1);
});

test('partial generation is flagged to the client', async () => {
  const u = await newUser('part');
  const up = await uploadPdf(u);
  const res = await api().post('/api/resources').set(u.h).send(resourceBody({ fileId: up.body.fileId }));
  rag.handler = (c) => (c.url === '/generate-quiz' ? { body: { status: 'partial', requested: 5, returned: 2, quizzes: [
    { question: 'a', options: ['1', '2', '3', '4'], correctAnswer: 1, explanation: '', topic: '' }, { question: 'b', options: ['1', '2', '3', '4'], correctAnswer: 2, explanation: '', topic: '' }] } } : null);
  const q = await api().post(`/api/resources/${res.body.data.id}/quiz/generate`).set(u.h).send({ count: 5 });
  assert.equal(q.body.partial, true);
  assert.match(q.body.message, /2 of 5/);
});

test('deleting a resource removes its file, RAG index, quiz and cards', async () => {
  const u = await newUser('del');
  const up = await uploadPdf(u);
  const res = await api().post('/api/resources').set(u.h).send(resourceBody({ fileId: up.body.fileId }));
  await api().post(`/api/resources/${res.body.data.id}/flashcards/generate`).set(u.h).send({ count: 5 });
  rag.calls.length = 0;
  assert.equal((await api().delete(`/api/resources/${res.body.data.id}`).set(u.h)).status, 200);
  assert.equal(await File.countDocuments({ _id: up.body.fileId }), 0);
  assert.ok(rag.calls.some((c) => c.method === 'DELETE' && c.url === `/documents/${up.body.fileId}`));
  assert.equal((await api().get(`/api/files/${up.body.fileId}/content`).set(u.h)).status, 404);
});

test('resource cannot attach another user\'s file', async () => {
  const a = await newUser('att_a');
  const b = await newUser('att_b');
  const up = await uploadPdf(a);
  const r = await api().post('/api/resources').set(b.h).send(resourceBody({ fileId: up.body.fileId }));
  assert.equal(r.status, 400);
});

// ───────────────────────── infra
test('liveness is cheap; readiness reflects dependencies', async () => {
  assert.equal((await api().get('/api/health')).status, 200);
  const ok = await api().get('/api/ready');
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.deepEqual(ok.body.checks, { mongodb: true, storage: true, rag_service: true });
  assert.equal(ok.body.optional.gemini_configured, true);
  rag.ready = false;
  assert.equal((await api().get('/api/ready')).status, 503);
  rag.ready = true;
});

test('CORS: only configured origins are allowed; oversized JSON rejected', async () => {
  const allowed = await api().options('/api/resources').set('Origin', 'https://app.example.com').set('Access-Control-Request-Method', 'GET');
  assert.equal(allowed.headers['access-control-allow-origin'], 'https://app.example.com');
  const denied = await api().get('/api/health').set('Origin', 'https://evil.example');
  assert.equal(denied.headers['access-control-allow-origin'], undefined);
  const u = await newUser('big');
  const r = await api().post('/api/resources').set(u.h).send({ title: 'x'.repeat(2 * 1024 * 1024) });
  assert.equal(r.status, 413);
});

test('production config validation', () => {
  const base = { isProd: true, mongoUri: 'm', jwtSecret: 'x'.repeat(40), clientUrl: 'https://a.com', internalApiToken: 'y'.repeat(30),
    ragServiceUrl: 'https://rag.onrender.com', storageDriver: 'supabase', supabaseUrl: 'u', supabaseSecretKey: 's', geminiApiKey: 'k' };
  assert.deepEqual(validateEnv(base), []);
  assert.ok(validateEnv({ ...base, jwtSecret: 'short' }).length);
  assert.ok(validateEnv({ ...base, clientUrl: '*' }).length);
  assert.ok(validateEnv({ ...base, storageDriver: 'local' }).length);
  assert.ok(validateEnv({ ...base, ragServiceUrl: 'http://localhost:8001' }).length);
  assert.ok(validateEnv({ ...base, internalApiToken: '' }).length);
});

test('local storage driver rejects path traversal', async () => {
  const { putObject } = await import('../src/services/storage.service.js');
  env.storageDriver = 'local';
  env.localStorageDir = '.tmp-test-storage';
  try {
    await assert.rejects(putObject('../../escape.txt', Buffer.from('x'), 'text/plain'), /Invalid storage path/);
  } finally {
    env.storageDriver = 'memory';
  }
});

test('AI tagging is labelled by source; Gemini failure yields clearly-flagged heuristic tags', async () => {
  const u = await newUser('tag');
  const r = await api().post('/api/resources').set(u.h).send(resourceBody({ title: 'Operating Systems deadlock notes' }));
  const id = r.body.data.id;
  const ok = await api().post(`/api/resources/${id}/analyze`).set(u.h);
  assert.equal(ok.body.data.resource.aiTagSource, 'gemini');
  assert.equal(ok.body.data.resource.aiTagsGenerated, true);
  geminiMode = 'fail';
  const bad = await api().post(`/api/resources/${id}/analyze`).set(u.h);
  assert.equal(bad.status, 200);
  assert.equal(bad.body.data.resource.aiTagSource, 'heuristic');
  assert.equal(bad.body.data.resource.aiTagsGenerated, false);
  assert.match(bad.body.message, /Gemini unavailable/);
});
