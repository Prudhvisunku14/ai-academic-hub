# Test Results

All numbers come from actual runs on 2026-12-08 (Windows 11, Node 24.14, Python 3.12.8) of branch `fix/production-readiness`. Nothing below is reported as passed without having been executed.

## Summary

| Suite | Command | Passed | Failed | Skipped | Blocked |
|---|---|---|---|---|---|
| RAG unit + integration (pytest; real embeddings, in-memory Mongo, fake LLM) | `cd rag-service && python -m pytest` | **40** | 0 | 0 | 0 |
| Express API integration (node:test + supertest; real mongod in memory, stub RAG) | `cd backend && npm test` | **22** | 0 | 0 | 0 |
| Process-level: restart persistence and dependency failures (real Mongo, RAG, API) | `cd e2e && node --test process/restart-and-failures.test.mjs` | **5** | 0 | 0 | 0 |
| Browser E2E, Playwright: desktop Chrome + Pixel 5 (full stack, mock LLM) | `cd e2e && npx playwright test` | **10** | 0 | 0 | 0 |
| Frontend production build | `cd frontend && npm run build` | ✓ | – | – | – |
| **Total automated tests** | | **77** | **0** | **0** | |

### Blocked (not executed, not counted above)

| Test | Reason |
|---|---|
| Live Gemini answer quality (`evaluate.py --live`) | No Gemini API key available |
| Live Supabase Storage upload/download | No Supabase credentials |
| Live MongoDB Atlas connectivity | No Atlas URI |
| Deployed smoke test, restart and log inspection (Phase 7) | Deployment not yet performed: needs Render/Vercel access |

## Feature coverage

| Feature | Covered by |
|---|---|
| Registration, login, profile | api: register/login/me, validation, forged/`alg:none`/garbage tokens on 12 routes; browser: register + onboarding + sign-out |
| Per-user isolation (2 users) | api: resources, profile, search, AI search, duplicates, files, quizzes, flashcards; RAG: query, summary, quiz, delete, re-ingest; browser/API: documents and resources |
| Resource create/edit/delete/search | api CRUD test; browser `library` test |
| Collections / saved resources | **Not changed and not automated**: these remain browser-local features, smoke-visible only |
| File upload and preview | api: magic-byte validation, size limit (413), private download, no public `/uploads`; browser: PDF attach → blob preview |
| PDF text extraction | RAG: pages, numbers preserved, corrupt / non-PDF / scanned rejected; api: extracted text stored |
| Semantic retrieval, multi-document | RAG integration + evaluation script |
| QA, citations, rejection | RAG: page citation per fact, paraphrases, unanswerable, below-threshold skips LLM, hallucinated quote rejected; browser: p.1 / p.4 chips, not-found badge |
| Summary (full coverage) | RAG: 40-page document, first and last page reach the model, invalid output → 502 |
| Quiz and flashcards | RAG: schema, counts, distinct options, answer index, evidence quote, partial, all-invalid → 502, unknown topic → 422; api: scoring, owner scoping, failed regeneration keeps data; browser: generate |
| Error handling / failure injection | LLM down → 502; RAG down → 503; Mongo down → 503 on both `/ready` probes; Supabase misconfigured → 502 + `/ready` 503; Mongo write failure → 503 with rollback |
| Persistence across restarts | process test: kill and restart RAG + API, then query → answered, page 3 |
| Prompt injection | RAG test + browser/API adversarial test |
| Mobile and desktop UI | Playwright projects `desktop` and `mobile` (Pixel 5); horizontal-overflow assertion |

## Defects found by the tests during this work (all fixed)

1. The hint could close its own `<hint>` tag (pytest).
2. Topic gate too loose for short keyword topics (pytest), which led to the separate `TOPIC_MIN_SCORE`.
3. Syntax error introduced in `ragClient.js` (browser E2E; CI now runs `node --check`).
4. `/api/ready` treated Gemini as essential (E2E).
5. Mobile tab overflow (Playwright mobile).
6. Pre-existing crash: opening any resource blanked the app (`PDFNotesViewerModal` TDZ).
7. A test made a real outbound Gemini call (now stubbed).
