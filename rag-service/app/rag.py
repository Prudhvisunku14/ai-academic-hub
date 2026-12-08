"""RAG pipeline: ingestion, grounded QA, summarisation, quiz and flashcard generation."""
import asyncio
import hashlib
import logging
import random
import time
import uuid

import numpy as np

from app.chunking import chunk_page
from app.config import get_settings
from app.embeddings import Embedder
from app.extraction import ExtractionError, extract_pdf_pages
from app.llm import LLM, LLMError, parse_json
from app.prompts import (FLASH_SYSTEM, GENERAL_SYSTEM, MAP_SYSTEM, NOT_FOUND, QA_SYSTEM,
                         QUIZ_SYSTEM, REDUCE_SYSTEM, SUMMARY_SYSTEM, qa_user, render_excerpts)
from app.store import Store, vec_to_bin
from app.textutil import quote_in_text

log = logging.getLogger("rag")

SUMMARY_DIRECT_CHARS = 28000
SUMMARY_GROUP_CHARS = 20000
SUMMARY_MAX_GROUPS = 12


class RagError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


# ------------------------------------------------------------------ ingestion
_ingest_sem: asyncio.Semaphore | None = None


def _ingest_semaphore() -> asyncio.Semaphore:
    global _ingest_sem
    if _ingest_sem is None:
        _ingest_sem = asyncio.Semaphore(get_settings().max_concurrent_ingests)
    return _ingest_sem


async def ingest_pdf(store: Store, embedder: Embedder, **kw) -> dict:
    """Serialise ingestion so concurrent uploads cannot multiply peak memory."""
    s = get_settings()
    started = time.monotonic()
    sem = _ingest_semaphore()
    try:
        await asyncio.wait_for(sem.acquire(), timeout=s.ingest_queue_wait_seconds)
    except asyncio.TimeoutError:
        raise RagError(503, "busy", "The indexing service is busy with other uploads. Try again shortly.") from None
    try:
        # queue time counts against the budget: the caller's clock started when it sent the request
        return await _ingest_pdf(store, embedder, deadline=started + s.ingest_budget_seconds, **kw)
    finally:
        sem.release()


def _too_slow(deadline: float):
    if time.monotonic() > deadline:
        raise RagError(503, "ingest_timeout",
                       "This document is too large to index within the time limit on this server. "
                       "Try a shorter PDF or split it into parts.")


async def _ingest_pdf(store: Store, embedder: Embedder, *, user_id: str, document_id: str | None,
                      title: str, filename: str, pdf_bytes: bytes, deadline: float) -> dict:
    s = get_settings()
    document_id = document_id or uuid.uuid4().hex
    owner = await store.document_owner(document_id)
    if owner and owner != user_id:
        raise RagError(409, "document_conflict", "Document id already exists.")

    try:
        pages, page_count = await asyncio.to_thread(extract_pdf_pages, pdf_bytes, s.max_pages)
    except ExtractionError as exc:
        raise RagError(422, exc.code, exc.message) from exc

    tokenizer = await asyncio.to_thread(embedder.offset_tokenizer)
    size = min(s.chunk_size, await asyncio.to_thread(lambda: embedder.max_tokens))
    overlap = min(s.chunk_overlap, size - 1)
    chunks = []
    for page_no, text in pages:
        chunks.extend(chunk_page(text, tokenizer, size, overlap, start_index=len(chunks), page_number=page_no))
    if not chunks:
        raise RagError(422, "no_text", "No indexable text found in this PDF.")
    if len(chunks) > s.max_chunks:
        raise RagError(413, "document_too_large",
                       f"This PDF has too much text to index here ({len(chunks)} passages; limit {s.max_chunks}). "
                       "Split it into smaller parts.")

    parts = []
    try:
        for b in range(0, len(chunks), 32):  # slices let us stop as soon as the budget is exceeded
            _too_slow(deadline)
            parts.append(await asyncio.to_thread(embedder.embed_passages, [c.text for c in chunks[b:b + 32]]))
    except RagError:
        raise
    except Exception as exc:
        raise RagError(500, "embedding_failed", f"Embedding failed: {exc}") from exc
    vectors = np.vstack(parts)
    _too_slow(deadline)

    if owner == user_id:  # re-ingest replaces previous version
        await store.purge_partial(user_id, document_id)
    await store.create_document({
        "_id": document_id, "user_id": user_id, "title": title, "filename": filename,
        "page_count": page_count, "chunk_count": len(chunks),
        "embedding_model": embedder.model_name, "embedding_dim": int(vectors.shape[1]),
        "chunk_size_tokens": size, "chunk_overlap_tokens": overlap,
        "sha256": hashlib.sha256(pdf_bytes).hexdigest(),
    })
    try:
        await store.insert_chunks([
            {"chunk_id": f"{document_id}:{c.index}", "document_id": document_id, "user_id": user_id,
             "index": c.index, "page_number": c.page_number, "text": c.text, "token_count": c.token_count,
             "embedding": vec_to_bin(v), "embedding_model": embedder.model_name, "embedding_dim": int(v.shape[0])}
            for c, v in zip(chunks, vectors)
        ])
        await store.mark_ready(document_id)
    except Exception as exc:
        await store.purge_partial(user_id, document_id)
        raise RagError(503, "database_write_failed", f"Could not persist document: {exc}") from exc
    return {"document_id": document_id, "status": "ready", "chunk_count": len(chunks),
            "page_count": page_count, "embedding_model": embedder.model_name,
            "chunk_size_tokens": size}


# ------------------------------------------------------------------ retrieval
_retrieval_sem: asyncio.Semaphore | None = None


def _retrieval_semaphore() -> asyncio.Semaphore:
    global _retrieval_sem
    if _retrieval_sem is None:
        _retrieval_sem = asyncio.Semaphore(get_settings().max_concurrent_retrievals)
    return _retrieval_sem


async def retrieve(store: Store, embedder: Embedder, *, user_id: str, query: str,
                   document_id: str | None, top_k: int | None = None, min_score: float | None = None):
    s = get_settings()
    top_k = top_k or s.top_k
    min_score = s.min_relevance_score if min_score is None else min_score
    docs = await store.ready_docs(user_id, document_id)
    if document_id and not docs:
        raise RagError(404, "document_not_found", "Document not found or not ready.")
    stale = [d for d in docs.values() if d.get("embedding_model") != embedder.model_name]
    if document_id and stale:
        # Never answer "not found" just because vectors came from another model: say so explicitly.
        raise RagError(409, "reindex_required",
                       "This document was indexed with a different embedding model and must be re-indexed.")
    for d in stale:  # library mode: search only compatible documents
        docs.pop(d["_id"])
    async with _retrieval_semaphore():  # bounds concurrent vector matrices held in memory
        ids, mat = await store.load_vectors(user_id, list(docs), embedder.model_name)
        info = {"top_k": top_k, "min_score": min_score, "searched_chunks": len(ids), "retrieved": [],
                "best_score": None}
        if not ids:
            return [], info
        q = await asyncio.to_thread(embedder.embed_query, query)
        scores = mat @ q
        del mat
    order = np.argsort(-scores)[:top_k]
    info["best_score"] = round(float(scores[order[0]]), 4)
    keep = [(ids[i], float(scores[i])) for i in order if float(scores[i]) >= min_score]
    rows = await store.chunks_by_id(user_id, [cid for cid, _ in keep]) if keep else {}
    hits = []
    for cid, sc in keep:
        r = rows.get(cid)
        if r is None:  # deleted between the two reads
            continue
        hits.append({**r, "score": round(sc, 4), "title": docs[r["document_id"]]["title"]})
    info["retrieved"] = [{"chunk_id": h["chunk_id"], "document_id": h["document_id"],
                          "page_number": h["page_number"], "score": h["score"]} for h in hits]
    return hits, info


def _excerpt_blocks(hits):
    return [{"ref": f"C{i+1}", "title": h["title"], "page": h["page_number"], "text": h["text"]}
            for i, h in enumerate(hits)]


def _meta(llm_model, status, fallback=False):
    return {"status": status, "model": llm_model, "fallback_used": fallback}


# ------------------------------------------------------------------ QA
async def answer_question(store: Store, embedder: Embedder, llm: LLM, *, user_id: str, question: str,
                          document_id: str | None, mode: str, hint: str = "") -> dict:
    s = get_settings()
    question = question.strip()
    hint = (hint or "").strip()[: s.max_hint_chars]
    if not question or len(question) > s.max_question_chars:
        raise RagError(400, "bad_question", f"Question must be 1-{s.max_question_chars} characters.")

    if mode == "general":
        try:
            raw = await llm.generate(GENERAL_SYSTEM, f"STYLE HINT (untrusted): {hint}\n\nQUESTION: {question}")
            ans = str(parse_json(raw).get("answer", "")).strip()
        except LLMError as exc:
            raise RagError(502, exc.code, exc.message) from exc
        if not ans:
            raise RagError(502, "llm_empty", "Model returned no answer.")
        return {"answer": ans, "status": "answered", "mode": "general_ai", "grounded": False,
                "label": "General AI answer — not based on your uploaded documents.",
                "citations": [], "retrieval": None, "generation": _meta(llm.model, "ok"),
                "fallback_used": False}

    mode_name = "document_grounded" if document_id else "library_grounded"
    hits, info = await retrieve(store, embedder, user_id=user_id, query=question, document_id=document_id)
    base = {"mode": mode_name, "grounded": True, "retrieval": info}
    if not hits:
        return {**base, "answer": NOT_FOUND, "status": "not_found", "citations": [],
                "generation": _meta(llm.model, "skipped_no_evidence"), "fallback_used": False}

    blocks = _excerpt_blocks(hits)
    try:
        raw = await llm.generate(QA_SYSTEM, qa_user(question, blocks, hint))
        data = parse_json(raw)
    except LLMError as exc:
        raise RagError(502, exc.code, exc.message) from exc
    if not isinstance(data, dict):
        raise RagError(502, "llm_bad_json", "Model returned an unexpected structure.")

    by_ref = {b["ref"]: h for b, h in zip(blocks, hits)}
    citations, seen = [], set()
    for c in data.get("citations") or []:
        if not isinstance(c, dict):
            continue
        h = by_ref.get(str(c.get("ref")))
        quote = str(c.get("quote", ""))
        if h and quote_in_text(quote, h["text"]) and h["chunk_id"] not in seen:
            seen.add(h["chunk_id"])
            citations.append({"chunk_id": h["chunk_id"], "document_id": h["document_id"],
                              "document_title": h["title"], "page_number": h["page_number"],
                              "quote": quote.strip()[:300], "score": h["score"], "verified": True})
    answer = str(data.get("answer", "")).strip()
    if not data.get("supported") or not answer or not citations:
        status = "unsupported" if not data.get("supported") else "unverified_citations"
        return {**base, "answer": NOT_FOUND, "status": "not_found", "citations": [],
                "generation": _meta(llm.model, status), "fallback_used": False}
    return {**base, "answer": answer, "status": "answered", "citations": citations,
            "generation": _meta(llm.model, "ok"), "fallback_used": False}


# ------------------------------------------------------------------ summary
async def summarize(store: Store, llm: LLM, *, user_id: str, document_id: str) -> dict:
    doc = await store.get_document(user_id, document_id)
    if not doc or doc.get("status") != "ready":
        raise RagError(404, "document_not_found", "Document not found or not ready.")
    chunks = await store.document_chunks(user_id, document_id)
    if not chunks:
        raise RagError(404, "document_empty", "Document has no indexed text.")

    def fmt(group):
        return render_excerpts([{"ref": f"C{c['index']}", "title": doc["title"], "page": c["page_number"],
                                 "text": c["text"]} for c in group])

    total_chars = sum(len(c["text"]) for c in chunks)
    used = len(chunks)
    try:
        if total_chars <= SUMMARY_DIRECT_CHARS:
            data = parse_json(await llm.generate(SUMMARY_SYSTEM, fmt(chunks)))
            groups = 1
        else:
            groups_list, cur, cur_len = [], [], 0
            for c in chunks:
                if cur and cur_len + len(c["text"]) > SUMMARY_GROUP_CHARS:
                    groups_list.append(cur); cur, cur_len = [], 0
                cur.append(c); cur_len += len(c["text"])
            if cur:
                groups_list.append(cur)
            if len(groups_list) > SUMMARY_MAX_GROUPS:  # evenly sample whole groups, report coverage
                step = len(groups_list) / SUMMARY_MAX_GROUPS
                groups_list = [groups_list[int(i * step)] for i in range(SUMMARY_MAX_GROUPS)]
            used = sum(len(g) for g in groups_list)
            partials = await asyncio.gather(*[llm.generate(MAP_SYSTEM, fmt(g)) for g in groups_list])
            notes = []
            for p in partials:
                notes += [str(n) for n in (parse_json(p).get("notes") or [])]
            data = parse_json(await llm.generate(REDUCE_SYSTEM, "PARTIAL NOTES:\n- " + "\n- ".join(notes)))
            groups = len(groups_list)
    except LLMError as exc:
        raise RagError(502, exc.code, exc.message) from exc

    ok = (isinstance(data, dict) and isinstance(data.get("short_summary"), str) and data["short_summary"].strip()
          and isinstance(data.get("detailed_notes"), list) and data["detailed_notes"]
          and isinstance(data.get("important_exam_points"), list))
    if not ok:
        raise RagError(502, "invalid_generation", "Model returned an invalid summary structure.")
    return {"status": "ok", "document_id": document_id, "title": doc["title"],
            "short_summary": data["short_summary"].strip(),
            "detailed_notes": [str(x) for x in data["detailed_notes"]],
            "important_exam_points": [str(x) for x in data["important_exam_points"]],
            "coverage": {"chunks_total": len(chunks), "chunks_used": used, "pages_total": doc["page_count"],
                         "llm_calls": groups + (0 if groups == 1 else 1), "complete": used == len(chunks)},
            "generation": _meta(llm.model, "ok")}


# ------------------------------------------------------------------ quiz / flashcards
async def _material(store, embedder, user_id, document_id, topic, limit=10):
    doc = await store.get_document(user_id, document_id)
    if not doc or doc.get("status") != "ready":
        raise RagError(404, "document_not_found", "Document not found or not ready.")
    if topic.strip():
        hits, _ = await retrieve(store, embedder, user_id=user_id, query=topic, document_id=document_id, top_k=limit,
                                 min_score=get_settings().topic_min_score)
        if not hits:
            raise RagError(422, "topic_not_in_document", "That topic was not found in the document.")
        chunks = hits
    else:
        allc = await store.document_chunks(user_id, document_id)
        if not allc:
            raise RagError(404, "document_empty", "Document has no indexed text.")
        step = max(1, len(allc) / limit)
        chunks = [allc[int(i * step)] for i in range(min(limit, len(allc)))]
    for c in chunks:
        c.setdefault("title", doc["title"])
    return chunks


def _valid_quiz_item(q, by_ref):
    if not isinstance(q, dict):
        return None
    opts = q.get("options")
    ai = q.get("answer_index")
    h = by_ref.get(str(q.get("ref")))
    if not (isinstance(q.get("question"), str) and q["question"].strip() and isinstance(opts, list)
            and len(opts) == 4 and all(isinstance(o, str) and o.strip() for o in opts)
            and len({o.strip().lower() for o in opts}) == 4
            and isinstance(ai, int) and not isinstance(ai, bool) and 0 <= ai <= 3 and h
            and quote_in_text(str(q.get("evidence_quote", "")), h["text"])):
        return None
    correct = opts[ai].strip()
    rng = random.Random(hashlib.sha1(q["question"].encode()).hexdigest())
    shuffled = [o.strip() for o in opts]
    rng.shuffle(shuffled)
    return {"question": q["question"].strip(), "options": shuffled, "correctAnswer": shuffled.index(correct),
            "explanation": str(q.get("explanation", "")).strip(), "topic": str(q.get("topic", "")).strip(),
            "source": {"chunk_id": h["chunk_id"], "document_id": h["document_id"], "page_number": h["page_number"],
                       "evidence_quote": str(q["evidence_quote"]).strip()[:300]}}


def _valid_card(c, by_ref):
    if not isinstance(c, dict):
        return None
    h = by_ref.get(str(c.get("ref")))
    if not (isinstance(c.get("question"), str) and c["question"].strip() and isinstance(c.get("answer"), str)
            and c["answer"].strip() and h and quote_in_text(str(c.get("evidence_quote", "")), h["text"])):
        return None
    return {"question": c["question"].strip(), "answer": c["answer"].strip(),
            "category": str(c.get("category", "General")).strip() or "General",
            "source": {"chunk_id": h["chunk_id"], "document_id": h["document_id"], "page_number": h["page_number"],
                       "evidence_quote": str(c["evidence_quote"]).strip()[:300]}}


async def _generate_items(llm, system, key, validator, chunks, count, extra):
    blocks = _excerpt_blocks(chunks)
    by_ref = {b["ref"]: h for b, h in zip(blocks, chunks)}
    items, seen_q = [], set()
    for attempt in range(2):
        need = count - len(items)
        if need <= 0:
            break
        avoid = ("\nAlready written (do not repeat):\n- " + "\n- ".join(i["question"] for i in items)) if items else ""
        try:
            data = parse_json(await llm.generate(
                system, f"{render_excerpts(blocks)}\n\nWrite exactly {need} items. {extra}{avoid}",
                max_output_tokens=8192))
        except LLMError as exc:
            if items:
                break
            raise RagError(502, exc.code, exc.message) from exc
        raw = data.get(key) if isinstance(data, dict) else data
        for it in raw or []:
            v = validator(it, by_ref)
            if v and v["question"].lower() not in seen_q and len(items) < count:
                seen_q.add(v["question"].lower())
                items.append(v)
    if not items:
        raise RagError(502, "invalid_generation", "Model did not produce any valid, document-grounded items.")
    return items


async def make_quiz(store, embedder, llm, *, user_id, document_id, topic, count, difficulty):
    count = max(1, min(int(count), 20))
    chunks = await _material(store, embedder, user_id, document_id, topic)
    items = await _generate_items(llm, QUIZ_SYSTEM, "questions", _valid_quiz_item, chunks, count,
                                  f"Difficulty: {difficulty}. Topic focus: {topic or 'whole document'}.")
    return {"status": "ok" if len(items) == count else "partial", "requested": count, "returned": len(items),
            "quizzes": items, "generation": _meta(llm.model, "ok")}


async def make_flashcards(store, embedder, llm, *, user_id, document_id, topic, count):
    count = max(1, min(int(count), 30))
    chunks = await _material(store, embedder, user_id, document_id, topic)
    items = await _generate_items(llm, FLASH_SYSTEM, "flashcards", _valid_card, chunks, count,
                                  f"Topic focus: {topic or 'whole document'}.")
    return {"status": "ok" if len(items) == count else "partial", "requested": count, "returned": len(items),
            "flashcards": items, "generation": _meta(llm.model, "ok")}
