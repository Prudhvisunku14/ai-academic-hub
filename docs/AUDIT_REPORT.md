# Audit Report — AI Academic Hub

Branch `fix/production-readiness`, audited against `master` @ `df3344d`.
Line numbers refer to **`master`** (before the fixes).

Severity: **Critical** (data exposure / data loss / security) · **High** (feature broken or misleading output) · **Medium** · **Low**.

## 1. Architecture as found

```
React (Vite) ──► Express API ──► MongoDB (resources, users, quizzes)
     │                 │  ├── Gemini (direct: quiz, flashcards, tagging, assistant fallback)
     │                 │  ├── Supabase Storage (public bucket) + local disk fallback
     │                 │  └── in-memory PDF cache (fallback "RAG")
     │                 └──► FastAPI RAG ──► in-memory vector list (lost on restart)
     │                                 ├── Mongo (writes failures ignored)
     │                                 ├── Supabase (failures ignored) / local disk
     │                                 └── Gemini (two separate engines, model fallback chains)
     └── user identity = client-chosen string (username / "guest_…") in localStorage
```

The app had **no authentication**. Every user shared one global profile, every resource was visible to everyone, and the RAG service trusted a `student_id` field sent by the browser.

## 2. Findings

| # | Sev | Location (master) | Root cause | Fix (where) | Status |
|---|-----|------------------|------------|-------------|--------|
| 1 | Critical | `backend/src/routes/*`, `app.js` | No authentication anywhere; no login/registration | JWT auth (`auth.controller.js`, `auth.middleware.js`), all routes behind `requireAuth` | Fixed |
| 2 | Critical | `backend/src/controllers/resource.controller.js:452` | `User.findOne()` returned the first user in the DB as everyone's profile | Profile bound to `req.user.id`; field whitelist (`utils/profile.js`) | Fixed |
| 3 | Critical | `resource.controller.js:139`, `quiz.controller.js:19`, flashcard/duplicate/search services | No owner filter: any user could read/edit/delete any resource, quiz, flashcard | Every query scoped by `owner` | Fixed |
| 4 | Critical | `backend/src/routes/rag.routes.js:28`, `rag-service/app/routes/query.py:11` | RAG identity = `student_id` from request body (spoofable) or random `guest_` id | Express derives the user from the JWT; RAG requires `X-Internal-Token` + `X-User-Id` (`app/security.py`) | Fixed |
| 5 | Critical | `backend/src/services/supabaseStorage.service.js:39`, `app.js:33` | Public bucket + public static `/uploads` → every uploaded document world-readable | Private bucket; owner-checked streaming `GET /api/files/:id/content` | Fixed |
| 6 | Critical | `backend/src/services/pdfExtractor.service.js:44,54` | Server fetched arbitrary user URLs (SSRF) and read arbitrary local paths (path traversal) | Extractor accepts only server-validated Buffers | Fixed |
| 7 | Critical | `resource.controller.js:60` | `...req.body` mass assignment (owner, AI fields, hashes) | Whitelisted payload `buildPayload()` | Fixed |
| 8 | Critical | `backend/database/seed.js:41` | `Resource.deleteMany()` wiped **all users'** data | Seeds one named user's tagged rows; refuses in production | Fixed |
| 9 | Critical | `backend/src/utils/debugLog.js:14` | Debug logger POSTed request data to `127.0.0.1:7790` and wrote a log file outside the project | Removed | Fixed |
| 10 | Critical | `backend/src/services/supabaseStorage.service.js:10,35` | `supabaseClient` and `BUCKET_NAME` undeclared → ReferenceError on every upload (ESM strict mode) | New `storage.service.js` | Fixed |
| 11 | High | `rag-service/app/vector_store/faiss_store.py:77` | Vectors kept in a process-global list: lost on restart, not shared between instances | Embeddings persisted in MongoDB (`rag_chunks`) and read at query time (`app/store.py`) | Fixed |
| 12 | High | `rag-service/app/routes/ingest.py:80` (and following `except: pass`) | Mongo insertion failures silently ignored | Errors → 503 `database_write_failed`, partial rows purged | Fixed |
| 13 | High | `rag-service/app/routes/ingest.py:61`, `app/storage.py` | Supabase failure ignored; silent fallback to container disk (ephemeral on Render) | RAG no longer stores files; Express storage throws `storage_failed` (502); local driver dev-only | Fixed |
| 14 | High | `backend/src/services/ragClient.js:11` | In-memory PDF cache "RAG" fallback (lost on restart, ungrounded) | Removed; outage → 503 `rag_unavailable` | Fixed |
| 15 | High | `ragClient.js` (askQuestion fallback), `rag-service/app/rag/pipeline.py:54` | When RAG/Gemini failed the user got a generic answer or raw chunk dressed up as an AI answer | Removed; errors surface; grounded mode returns the exact not-found sentence | Fixed |
| 16 | High | `summary_engine.py:55`, `quiz_engine.py:61`, `flashcard_engine.py:53`, `ragClient.js` quiz/flashcard catch blocks | Placeholder summaries/quizzes/flashcards returned with `success: true` | Removed; schema-validated generation or 502 `invalid_generation`; `partial` flagged | Fixed |
| 17 | High | `rag/pipeline.py` | No minimum relevance threshold: always sent top-k, however irrelevant | `MIN_RELEVANCE_SCORE` (calibrated, see RAG_EVALUATION) + LLM support check | Fixed |
| 18 | High | `rag/pipeline.py` | Citations = every retrieved chunk, regardless of whether the answer used it | Model must return verbatim quotes per excerpt; server verifies quote ⊂ chunk text; only verified citations returned | Fixed |
| 19 | High | `rag-service/app/embeddings/embedder.py:10` | Hardcoded `all-MiniLM-L6-v2`, ignoring `EMBEDDING_MODEL`; a second `app/embeddings.py` (bge) was shadowed by the package | One `app/embeddings.py` driven by settings; chunks tagged with model id | Fixed |
| 20 | High | `parser.py:42`, `config.py:18` | `CHUNK_SIZE/OVERLAP` ignored (word chunks of 500 hard-coded); 500 words ≫ MiniLM 256-token limit → silent truncation | Token-aware chunking with the model tokenizer, capped at `max_seq_length` | Fixed |
| 21 | High | `summary_engine.py:18,26` | Summary used only the first 10 chunks / 8000 chars | Map-reduce over all chunks; `coverage` reported | Fixed |
| 22 | High | `trocr.py:48` | OCR error strings (`"[… Error during OCR …]"`) indexed as document text | OCR removed (did not fit memory budget); scanned PDFs rejected with 422 `no_text` | Fixed |
| 23 | High | `ai_engine/llm_service.py:11`, `app/llm.py:37`, backend `ragClient.js`, `quiz.service.js`, `flashcard.service.js`, `aiTagging.service.js` | Two Python Gemini engines + four Node ones, each with its own model fallback chain (incl. non-existent `gemini-3.6-flash`) | One client per runtime (`app/llm.py`, `services/gemini.js`), configured model only | Fixed |
| 24 | Medium | `backend/.env.example:5` vs RAG port 8001 | Port mismatch 8000/8001 | Unified on 8001 | Fixed |
| 25 | High | `rag.routes.js:7`, `app.js:28`, `upload.routes.js:25` | RAG upload had no size limit; 50 MB JSON/base64 bodies; no content validation | `MAX_UPLOAD_MB` (25) in both services, magic-byte sniffing, JSON 1 MB | Fixed |
| 26 | High | `app.js:40`, `rag-service/main.py` | `/health` returned OK even with DB down | `/health` = liveness; `/ready` = dependency checks returning 503 | Fixed |
| 27 | High | `backend/database/db.js:27` | Failed Atlas connection silently switched to a throw-away in-memory MongoDB | Removed; production exits if DB unreachable | Fixed |
| 28 | Medium | `backend/src/config/env.js:10`, `app.js:24` | Default JWT secret `replace-this-in-production`; CORS `*` allowed | `validateEnv()` refuses to start in production with weak/missing secrets or `*` | Fixed |
| 29 | Medium | `aiResourceSearch.service.js:110` | "No match" fell back to returning **all** resources as if they matched | Removed | Fixed |
| 30 | Medium | `aiTagging.service.js` | Heuristic tags stored as `aiTagsGenerated: true` | `aiTagSource: gemini|heuristic`, flag only for Gemini | Fixed |
| 31 | Medium | `rag-service/app/embeddings.py:26` | `passage:`/`query:` prefixes (E5 convention) used with a BGE model | Correct per-family prefixes | Fixed |
| 32 | Medium | `rag-service/app/document_processor/text_cleaner.py` | Cleaner deleted `$`, URLs, “page N”, LaTeX → destroyed facts before indexing | Conservative cleaner (`app/textutil.py`) | Fixed |
| 33 | High | `frontend/src/components/PDFNotesViewerModal.jsx:98,123` | Effect called `loadFlashcards` while it was in the TDZ → **opening any resource blanked the whole app** (found by browser E2E) | Function declarations (hoisted) | Fixed |
| 34 | Medium | `frontend/src/components/ai/AIStudyAssistant.jsx` tab row | Tab row overflowed horizontally on mobile (found by E2E) | Scrollable row; overflow regression assertion | Fixed |
| 35 | Medium | `AIStudyAssistant.jsx:16`, `App.jsx` | Identity/profile cached in `localStorage` and shared by whoever used the browser | Server is the source of truth; sign-out wipes local user data | Fixed |
| 36 | Medium | flashcard regenerate | Old cards deleted **before** regeneration; a failure lost them | Generate first, then replace | Fixed |
| 37 | Medium | `quiz.service.js:31` | Quiz/flashcards from first 8000 chars only, ungrounded | Generated by RAG from the indexed document, evidence-quote validated | Fixed |
| 38 | Low | repo root `summarizer.py`, `requirements.txt` (torch/transformers), `pyproject.toml`, `backend/text_cleaner.py`, `rag-service/node-integration/` | Dead duplicate code / conflicting dependency manifests | Removed | Fixed |
| 39 | Low | `error.middleware.js` | Stack traces could leak; multer/body errors returned 500 | Mapped to 400/413/415; 5xx message generic in production | Fixed |

## 3. Remaining issues / not done

| Item | Severity | Notes |
|------|----------|-------|
| Live Gemini answer-quality evaluation | — | **Blocked**: no Gemini key was available in this session. `scripts/evaluate.py --live N` is ready. |
| Live Supabase / Atlas validation, deployment | — | **Blocked** on credentials (see DEPLOYMENT.md). |
| OCR for scanned PDFs | Medium | Removed rather than faked; scanned PDFs are rejected with a clear message. Re-adding needs a hosted OCR API or a larger instance. |
| Vector search scale | Medium | Query-time load of the user's embeddings from Mongo (exact cosine). Fine for student-sized libraries (thousands of chunks); for large libraries move to Atlas Vector Search (index on `rag_chunks.embedding` + filter on `user_id`). |
| JWT in `localStorage` | Medium | XSS would expose the token. No `dangerouslySetInnerHTML` found in the app; migrating to httpOnly cookies requires same-site domains (Vercel ↔ Render are cross-site). |
| Legacy rows without `owner` | Low | Pre-existing resources in an existing database have `owner: null` and are not visible to anyone. Assign them manually if they must be kept. |
| Collections / "Saved" view | Low | Still browser-local (`localStorage`), as before; not server-synced. |
| Retrieval threshold overlap | Medium | Relevance scores of answerable vs unanswerable questions overlap for bge-small (see RAG_EVALUATION); the LLM-support + quote-verification gate carries the rejection. |
| RAG memory on 512 MB plans | High (ops) | Measured ~400 MB idle / ~510 MB under load. See DEPLOYMENT.md. |
