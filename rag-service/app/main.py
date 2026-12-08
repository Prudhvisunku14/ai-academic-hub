import logging
import time
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import rag
from app.config import get_settings
from app.embeddings import get_embedder
from app.llm import get_llm
from app.security import require_internal_user
from app.store import Store

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("rag.main")

STATE: dict = {"store": None, "client": None, "started_at": time.time()}


def get_store() -> Store:
    if STATE["store"] is None:
        raise HTTPException(503, {"code": "database_unavailable", "message": "MongoDB is not connected."})
    return STATE["store"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    errs = s.startup_errors()
    if errs and s.is_production:
        raise RuntimeError("Invalid configuration: " + "; ".join(errs))
    for e in errs:
        log.warning("config problem: %s", e)
    if s.mongodb_uri and STATE["store"] is None:
        from motor.motor_asyncio import AsyncIOMotorClient
        client = AsyncIOMotorClient(s.mongodb_uri, serverSelectionTimeoutMS=8000)
        db = client.get_default_database(default=s.mongodb_db_name)
        STATE["client"], STATE["store"] = client, Store(db)
        try:
            await STATE["store"].ensure_indexes()
        except Exception as exc:
            log.error("MongoDB index setup failed: %s", exc)
    t0 = time.perf_counter()
    try:
        import asyncio
        await asyncio.to_thread(get_embedder().load)
        log.info("embedding model %s loaded in %.1fs", get_embedder().model_name, time.perf_counter() - t0)
    except Exception as exc:
        log.error("embedding model failed to load: %s", exc)
    yield
    if STATE["client"]:
        STATE["client"].close()


app = FastAPI(title="Academic Hub RAG service", lifespan=lifespan)


@app.exception_handler(rag.RagError)
async def rag_error_handler(_req, exc: rag.RagError):
    return JSONResponse(status_code=exc.status, content={"detail": {"code": exc.code, "message": exc.message}})


@app.get("/health")
async def health():
    """Liveness only: the process is up. Use /ready for dependency state."""
    return {"status": "ok"}


def memory_mb() -> dict | None:
    """Current and peak resident memory from /proc (Linux, e.g. Render). None elsewhere."""
    try:
        with open("/proc/self/status", encoding="ascii") as f:
            vals = {k: int(v.split()[0]) for k, v in (ln.split(":", 1) for ln in f) if k in ("VmRSS", "VmHWM")}
        return {"rss": round(vals["VmRSS"] / 1024, 1), "peak": round(vals["VmHWM"] / 1024, 1)}
    except (OSError, KeyError, ValueError):
        return None


@app.get("/ready")
async def ready():
    s = get_settings()
    checks = {"mongodb": False, "embedding_model": get_embedder().loaded,
              "gemini_configured": bool(s.gemini_api_key), "internal_token_configured": bool(s.internal_api_token)}
    detail: dict = {"embedding_model_name": get_embedder().model_name, "embedding_runtime": "onnxruntime",
                    "embedding_load_seconds": get_embedder().load_seconds, "llm_model": s.gemini_model,
                    "memory_mb": memory_mb()}
    if STATE["store"] is not None:
        try:
            await STATE["store"].ping()
            checks["mongodb"] = True
            detail["stale_chunks_other_model"] = await STATE["store"].stale_chunk_count(get_embedder().model_name)
        except Exception as exc:
            detail["mongodb_error"] = str(exc)[:200]
    ok = all(checks.values())
    return JSONResponse(status_code=200 if ok else 503, content={"status": "ready" if ok else "degraded",
                                                                 "checks": checks, **detail})


class QueryReq(BaseModel):
    question: str
    document_id: str | None = None
    mode: Literal["grounded", "general"] = "grounded"
    system_prompt_hint: str = ""


class SummaryReq(BaseModel):
    document_id: str


class QuizReq(BaseModel):
    document_id: str
    topic: str = ""
    count: int = Field(5, ge=1, le=20)
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"


class CardReq(BaseModel):
    document_id: str
    topic: str = ""
    count: int = Field(6, ge=1, le=30)


@app.post("/ingest/pdf")
async def ingest(file: UploadFile = File(...), title: str = Form(...), document_id: str | None = Form(None),
                 user_id: str = Depends(require_internal_user), store: Store = Depends(get_store)):
    s = get_settings()
    data = await file.read(s.max_upload_mb * 1024 * 1024 + 1)
    if len(data) > s.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, {"code": "too_large", "message": f"File exceeds {s.max_upload_mb} MB."})
    return await rag.ingest_pdf(store, get_embedder(), user_id=user_id, document_id=document_id,
                                title=title[:250], filename=(file.filename or title)[:250], pdf_bytes=data)


@app.post("/query")
async def query(req: QueryReq, user_id: str = Depends(require_internal_user), store: Store = Depends(get_store)):
    return await rag.answer_question(store, get_embedder(), get_llm(), user_id=user_id, question=req.question,
                                     document_id=req.document_id, mode=req.mode, hint=req.system_prompt_hint)


@app.post("/summarize")
async def summarize(req: SummaryReq, user_id: str = Depends(require_internal_user), store: Store = Depends(get_store)):
    return await rag.summarize(store, get_llm(), user_id=user_id, document_id=req.document_id)


@app.post("/generate-quiz")
async def quiz(req: QuizReq, user_id: str = Depends(require_internal_user), store: Store = Depends(get_store)):
    return await rag.make_quiz(store, get_embedder(), get_llm(), user_id=user_id, document_id=req.document_id,
                               topic=req.topic, count=req.count, difficulty=req.difficulty)


@app.post("/generate-flashcards")
async def flashcards(req: CardReq, user_id: str = Depends(require_internal_user), store: Store = Depends(get_store)):
    return await rag.make_flashcards(store, get_embedder(), get_llm(), user_id=user_id, document_id=req.document_id,
                                     topic=req.topic, count=req.count)


@app.get("/documents")
async def documents(user_id: str = Depends(require_internal_user), store: Store = Depends(get_store)):
    docs = await store.list_documents(user_id)
    model = get_embedder().model_name
    return {"documents": [{"document_id": d["_id"], "title": d["title"], "status": d["status"],
                           "page_count": d.get("page_count"), "chunk_count": d.get("chunk_count"),
                           "embedding_model": d.get("embedding_model"),
                           "needs_reindex": d.get("embedding_model") != model} for d in docs]}


@app.delete("/documents/{document_id}")
async def delete_document(document_id: str, user_id: str = Depends(require_internal_user),
                          store: Store = Depends(get_store)):
    if not await store.delete_document(user_id, document_id):
        raise HTTPException(404, {"code": "document_not_found", "message": "Document not found."})
    return {"deleted": True}
