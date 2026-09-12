Paste the block below into Codex (in VS Code) with your existing project open.
It tells Codex exactly what to wire up and where.

---

I have an existing Node/Express app that already uses MongoDB Atlas (for app data) and
Supabase Storage (for files). I'm adding an AI study assistant: students upload
PDFs and can ask questions or request summaries grounded in their own uploaded material.

I have a separate Python FastAPI microservice (folder: `rag-service/`) that already
handles PDF text extraction, chunking, embedding (self-hosted bge-small, no API key),
storage of the raw file in Supabase Storage and metadata/chunks/embeddings in MongoDB,
retrieval, and generation via Gemini. It exposes three endpoints: `POST /ingest/pdf`,
`POST /query`, `POST /summarize`.

Please do the following in my existing Express app:

1. Copy `rag-service/node-integration/ragClient.js` and `ragRoutes.js` into my
   project (suggest a sensible location based on my existing folder structure).
2. Install `axios`, `form-data`, and `multer` as dependencies.
3. Mount the new router in my main app entrypoint under `/api`, matching the
   pattern my other routes already use for auth middleware — adapt
   `req.user.id` in `ragRoutes.js` to whatever my existing auth middleware
   actually sets (inspect my current auth middleware first and tell me if it
   uses a different property name).
4. Add `RAG_SERVICE_URL=http://localhost:8000` to my `.env` and `.env.example`.
5. Add a short section to my README documenting the three new endpoints:
   `POST /api/pdfs/upload`, `POST /api/assistant/ask`, `POST /api/assistant/summarize`.
6. Do not modify anything inside `rag-service/` — that service is already built
   and runs independently (see `rag-service/README.md` for how to start it).

Ask me before making changes to my auth middleware, database models, or any
existing route file — only add new files/routes unless a change elsewhere is
strictly required to wire this in.

---
