"""MongoDB persistence for documents, chunks and embeddings (the durable source of truth).

Retrieval always reads embeddings from MongoDB, so nothing is lost on restart or
redeploy and every service instance sees the same data.
"""
from datetime import datetime, timezone

import numpy as np
from bson import Binary

DOCS = "rag_documents"
CHUNKS = "rag_chunks"


def _now():
    return datetime.now(timezone.utc)


def vec_to_bin(v: np.ndarray) -> Binary:
    return Binary(np.asarray(v, dtype=np.float32).tobytes())


def bin_to_vec(b) -> np.ndarray:
    return np.frombuffer(bytes(b), dtype=np.float32)


class Store:
    def __init__(self, db):
        self.db = db
        self.docs = db[DOCS]
        self.chunks = db[CHUNKS]

    async def ensure_indexes(self):
        await self.chunks.create_index("chunk_id", unique=True)
        await self.chunks.create_index([("user_id", 1), ("document_id", 1), ("index", 1)])
        await self.docs.create_index([("user_id", 1), ("created_at", -1)])

    async def ping(self) -> bool:
        await self.db.command("ping")
        return True

    # ---- documents -------------------------------------------------
    async def get_document(self, user_id: str, document_id: str):
        return await self.docs.find_one({"_id": document_id, "user_id": user_id})

    async def document_owner(self, document_id: str):
        d = await self.docs.find_one({"_id": document_id}, {"user_id": 1})
        return d["user_id"] if d else None

    async def create_document(self, doc: dict):
        doc = {**doc, "status": "processing", "created_at": _now()}
        await self.docs.insert_one(doc)

    async def mark_ready(self, document_id: str, **fields):
        await self.docs.update_one({"_id": document_id},
                                   {"$set": {"status": "ready", "ready_at": _now(), **fields}})

    async def insert_chunks(self, rows: list[dict]):
        if rows:
            await self.chunks.insert_many(rows, ordered=True)

    async def delete_document(self, user_id: str, document_id: str) -> bool:
        r = await self.docs.delete_one({"_id": document_id, "user_id": user_id})
        if r.deleted_count:
            await self.chunks.delete_many({"document_id": document_id, "user_id": user_id})
            return True
        return False

    async def purge_partial(self, user_id: str, document_id: str):
        await self.chunks.delete_many({"document_id": document_id, "user_id": user_id})
        await self.docs.delete_one({"_id": document_id, "user_id": user_id})

    async def list_documents(self, user_id: str):
        cur = self.docs.find({"user_id": user_id}).sort("created_at", -1)
        return [d async for d in cur]

    async def ready_docs(self, user_id: str, document_id: str | None):
        q: dict = {"user_id": user_id, "status": "ready"}
        if document_id:
            q["_id"] = document_id
        return {d["_id"]: d async for d in self.docs.find(q)}

    # ---- chunks ----------------------------------------------------
    async def load_vectors(self, user_id: str, document_ids: list[str], model: str):
        """Return (chunk_ids, matrix) for the user's READY documents, embeddings from MongoDB.

        Only ids and vectors are fetched (no chunk text), and the matrix is filled in place, so a
        query over a large library costs ~1.6 KB per chunk instead of whole documents.
        """
        if not document_ids:
            return [], np.zeros((0, 0), dtype=np.float32)
        q = {"user_id": user_id, "document_id": {"$in": document_ids}, "embedding_model": model}
        ids: list[str] = []
        vecs: list[np.ndarray] = []
        async for r in self.chunks.find(q, {"_id": 0, "chunk_id": 1, "embedding": 1}):
            ids.append(r["chunk_id"])
            vecs.append(bin_to_vec(r["embedding"]))
        if not ids:
            return [], np.zeros((0, 0), dtype=np.float32)
        return ids, np.vstack(vecs)

    async def chunks_by_id(self, user_id: str, chunk_ids: list[str]) -> dict:
        cur = self.chunks.find({"user_id": user_id, "chunk_id": {"$in": chunk_ids}}, {"embedding": 0})
        return {r["chunk_id"]: r async for r in cur}

    async def document_chunks(self, user_id: str, document_id: str):
        cur = self.chunks.find({"user_id": user_id, "document_id": document_id},
                               {"embedding": 0}).sort("index", 1)
        return [r async for r in cur]

    async def stale_chunk_count(self, model: str) -> int:
        return await self.chunks.count_documents({"embedding_model": {"$ne": model}})
