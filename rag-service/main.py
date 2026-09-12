from fastapi import FastAPI
from app.routes import ingest, query
from app.mongo import close_client

app = FastAPI(title="Student RAG service")

app.include_router(ingest.router, tags=["ingest"])
app.include_router(query.router, tags=["query"])


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.on_event("shutdown")
async def shutdown():
    close_client()
