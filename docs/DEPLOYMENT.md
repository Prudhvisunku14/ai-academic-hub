# Deployment

Target architecture:

```
Browser ──HTTPS──► Vercel (frontend/, Vite static)
   │ Authorization: Bearer <JWT>
   ▼
Render web service: academic-hub-api (backend/, Node 22)
   ├── MongoDB Atlas  (users, resources, files metadata, quizzes, flashcards)
   ├── Supabase Storage, PRIVATE bucket "academic-files" (original files)
   ├── Gemini (auto-tagging only)
   └──HTTPS + X-Internal-Token + X-User-Id──► Render web service: academic-hub-rag (rag-service/, Python 3.12)
                                                ├── MongoDB Atlas (rag_documents, rag_chunks + embeddings)
                                                └── Gemini (grounded QA, summary, quiz, flashcards)
```

## Before → after

| Concern | Before | After |
|---|---|---|
| Identity | client-chosen `student_id` | JWT (Express) → internal token + user id (RAG) |
| Vectors | Python list in RAM | MongoDB `rag_chunks` (float32 binary, model-tagged), read at query time: survives restarts, shared by instances |
| Files | public bucket / container disk | private bucket, owner-checked streaming |
| Failures | fake answers, placeholder quizzes, swallowed errors | explicit 4xx/5xx with codes; UI shows them |
| Health | always 200 | `/health` liveness, `/ready` dependency checks (503) |

## Runtime versions

- Node 22 (`.nvmrc`; `engines` field `>=20.11 <25`; `NODE_VERSION=22.12.0` on Render)
- Python 3.12.8 (`rag-service/.python-version`; `PYTHON_VERSION` on Render)
- CPU-only PyTorch 2.5.1 from the PyTorch CPU wheel index. Verified versions: numpy 1.26.4, sentence-transformers 3.3.1, transformers 4.47.1. The full pinned set is in `rag-service/requirements.lock.txt`.

## Environment variables

See `backend/.env.example`, `rag-service/.env.example` and `frontend/.env.example`. Secrets are entered in the Render/Vercel dashboards and never committed.

| Variable | Service | Notes |
|---|---|---|
| `MONGODB_URI` | api, rag | same Atlas cluster/db; Atlas *Network Access* must allow Render egress (Render publishes static outbound IPs per region, or use 0.0.0.0/0 + strong credentials) |
| `INTERNAL_API_TOKEN` | api, rag | identical; blueprint generates it on RAG and copies to API |
| `JWT_SECRET` | api | ≥32 chars; blueprint generates |
| `CLIENT_URL` | api | exact Vercel origin(s), comma-separated, e.g. `https://academic-hub.vercel.app` |
| `RAG_SERVICE_URL` | api | `https://academic-hub-rag.onrender.com` |
| `GEMINI_API_KEY` | api, rag | server-side only |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | api | service-role key; server-side only |
| `VITE_API_BASE_URL` | frontend (Vercel) | `https://academic-hub-api.onrender.com/api`; the ONLY frontend variable; public |

**Never** put Gemini/Supabase/Mongo keys in `VITE_*` variables: they are compiled into the public JS bundle. The old `VITE_SUPABASE_ANON_KEY` was removed (unused).

## Capacity / plan (decision needed from the owner)

Measured RAG service memory: **~400 MB idle, ~510 MB after ingest + queries**; cold start 12 s locally (+ model download at build time, cached in `HF_HOME`). Render Free and Starter instances have **512 MB** RAM:

- It may run on 512 MB for light use, but large PDFs (bigger embedding batches) risk OOM restarts.
- Free instances also sleep after inactivity (≈1 min cold start incl. model load).
- **Recommended:** RAG on a 2 GB instance (Render "Standard") — a paid upgrade I have **not** made; it needs your approval.
- Cheaper alternative (code change, not done): swap PyTorch for ONNX Runtime (`fastembed`), roughly halving memory.

The Express API fits comfortably in 512 MB (~100 MB).

OCR was removed: TrOCR (~1.3 GB) cannot fit these plans.

## Steps

1. **Atlas**: create/choose cluster + database user; allow Render egress; copy URI (do not reuse a database that holds unrelated apps' collections named `users`, `resources`, `files`, `rag_*`).
2. **Supabase**: project → Storage. The API creates the bucket `academic-files` as **private** on first use (or create it yourself, Public = off). Copy project URL + service-role key.
3. **Render (RAG first)**: New → Blueprint → this repo/branch → review `render.yaml` (plans!). Set `MONGODB_URI`, `GEMINI_API_KEY`. Wait for `/ready` = 200 (`checks.mongodb`, `embedding_model`, `gemini_configured` all true).
4. **Render (API)**: set `MONGODB_URI`, `RAG_SERVICE_URL`, `CLIENT_URL` (temporary value until Vercel URL exists), `GEMINI_API_KEY`, `SUPABASE_*`. Verify `GET /api/ready` = 200.
5. **Vercel**: import repo, Root Directory `frontend`, framework Vite, env `VITE_API_BASE_URL`. Deploy a **preview**; add the preview origin to `CLIENT_URL`; run smoke tests; then promote to production and set `CLIENT_URL` to the production origin.
6. **Smoke test (Phase 7)**: register → upload PDF → ask fact question (page citation) → ask unrelated question (rejection) → summary/quiz/flashcards → *Manual Deploy → Restart* RAG + API → repeat question → second account cannot see the document → check Render logs for 5xx.

The Playwright suite can target a deployed frontend once a `baseURL` override is added. (Not done yet: it currently starts a local stack.)

## Health endpoints

| Service | Liveness | Readiness |
|---|---|---|
| RAG | `GET /health` | `GET /ready` → 503 unless Mongo reachable, model loaded, Gemini key + internal token configured |
| API | `GET /api/health` | `GET /api/ready` → 503 unless Mongo, storage and RAG are ready (Gemini reported under `optional`) |

Render's health check uses `/ready` for RAG (do not route traffic before the model is loaded) and `/api/health` for the API (a RAG outage should not pull the API out of rotation; the API reports it per request).

## CI

`.github/workflows/ci.yml` runs on push/PR:

- the backend tests with a `node --check` of every source file
- RAG pytest and the evaluation
- the frontend build
- the full-stack process tests and Playwright (desktop + mobile)
