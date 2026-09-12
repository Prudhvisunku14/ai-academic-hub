# Student RAG service

A FastAPI microservice that adds PDF Q&A and summarization to your existing app.

Architecture:
- **MongoDB Atlas** — document metadata, extracted chunks, embeddings
- **Supabase Storage** — raw PDF files
- **FastAPI** — extraction, chunking, embedding, retrieval, generation
- **Express.js** (your existing app) — everything else

No Postgres, no pgvector, no S3/R2 — just the two services you're already using.

## What it does
- `POST /ingest/pdf` — upload a PDF, extract text, chunk it, embed it, store it
- `POST /query` — ask a question, get an answer grounded in the student's own docs + citations
- `POST /summarize` — get a structured summary of one uploaded document

## Setup

1. Create a bucket in Supabase Storage (e.g. `pdfs`) — Storage tab in your Supabase project.
2. Grab your Supabase project URL and **service_role** key (Settings → API) — the service
   key is needed because uploads happen server-side, not from the browser.
3. Have a MongoDB Atlas connection string ready (same cluster your Node app already uses,
   or a separate one — either works, this service just needs its own database name).
4. `cp .env.example .env` and fill in `GEMINI_API_KEY`, `MONGODB_URI`, `SUPABASE_URL`,
   `SUPABASE_SERVICE_KEY`.
5. `pip install -r requirements.txt`
6. `uvicorn main:app --reload --port 8000`
7. First request will download the embedding model (~130MB) — expect a slow first call.

No schema migration step — MongoDB collections (`documents`, `chunks`) are created
automatically on first insert.

### Recommended Mongo indexes (optional, do this once you have real traffic)
```python
# one-time, e.g. in a Python shell connected to your DB
db.chunks.create_index("student_id")
db.chunks.create_index("document_id")
```

## Wiring into your existing Node app
See `node-integration/ragClient.js` and `node-integration/ragRoutes.js` — copy both
into your Express project, `npm install axios form-data multer`, mount the router,
and set `RAG_SERVICE_URL=http://localhost:8000` in your Node app's env.

## Notes
- Embeddings are self-hosted (`bge-small-en`) — free, no API key, no rate limit.
- Generation uses Gemini 2.5 Flash — free tier, swap the model name in `app/llm.py` if needed.
- Similarity search happens in Python (numpy dot product over each student's chunks),
  not in MongoDB — Atlas Vector Search needs a paid tier (M10+), so this keeps everything
  on the free M0 tier. This scales fine for a single student's personal document set;
  revisit only if one student accumulates tens of thousands of chunks.
- `student_id` filtering happens on every Mongo query — students never see each other's material.
- Everything runs synchronously right now (upload blocks until processing finishes).
  Fine for an MVP; add a queue in front of `/ingest/pdf` later if uploads get large.
