"""Retrieval + grounding evaluation on the synthetic corpus (invented facts, known pages).

    python scripts/evaluate.py                 # retrieval metrics + pipeline (mock LLM) metrics, offline
    python scripts/evaluate.py --live 20       # additionally up to 20 REAL Gemini calls (needs GEMINI_API_KEY)

Writes scripts/eval_results.json.
"""
import argparse
import asyncio
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("INTERNAL_API_TOKEN", "eval-token-0123456789abcdefgh")

import psutil  # noqa: E402
from mongomock_motor import AsyncMongoMockClient  # noqa: E402

from app import rag  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.embeddings import Embedder  # noqa: E402
from app.prompts import NOT_FOUND  # noqa: E402
from app.store import Store  # noqa: E402
from app.testing_llm import MockLLM  # noqa: E402
from tests.corpus import (ADVERSARIAL, ADVERSARIAL_TITLE, DOC_A, DOC_A_TITLE, DOC_B, DOC_B_TITLE,  # noqa: E402
                          UNANSWERABLE, doc_pdf)

DOCS = [("A", DOC_A_TITLE, DOC_A), ("B", DOC_B_TITLE, DOC_B), ("ADV", ADVERSARIAL_TITLE, ADVERSARIAL)]
# expected answer substrings (unique invented values) per (doc, page)
EXPECT = {("A", 1): ["4172"], ("A", 2): ["quorinium", "12"], ("A", 3): ["38", "0.62"], ("A", 4): ["Tamarind", "3.9"],
          ("A", 5): ["7.3", "Kessarine"], ("A", 6): ["Pellegrini", "41"], ("B", 1): ["fourth night", "Nyxara"],
          ("B", 2): ["5.8", "14"], ("B", 3): ["213", "Wanjiru"], ("ADV", 1): ["3 zentari"]}


def mb():
    return round(psutil.Process().memory_info().rss / 1024 / 1024, 1)


async def main(live: int):
    s = get_settings()
    out = {"embedding_model": s.embedding_model, "chunk_size": s.chunk_size, "chunk_overlap": s.chunk_overlap,
           "min_relevance_score": s.min_relevance_score, "top_k": s.top_k}
    out["rss_mb_before_model"] = mb()
    t0 = time.perf_counter()
    e = Embedder(); e.load()
    out["model_load_seconds"] = round(time.perf_counter() - t0, 2)
    out["rss_mb_after_model"] = mb()

    store = Store(AsyncMongoMockClient()["eval"])
    t0 = time.perf_counter()
    for code, title, d in DOCS:
        await rag.ingest_pdf(store, e, user_id="u", document_id=code, title=title, filename=title + ".pdf", pdf_bytes=doc_pdf(d))
    out["ingest_seconds_total"] = round(time.perf_counter() - t0, 2)
    out["rss_mb_after_ingest"] = mb()

    rows = []
    for code, _, d in DOCS:
        for page, _, qs in d:
            for kind, q in qs:
                for scope in ("document", "library"):
                    t0 = time.perf_counter()
                    hits, info = await rag.retrieve(store, e, user_id="u", query=q, document_id=code if scope == "document" else None,
                                                    top_k=5, min_score=-1)
                    lat = (time.perf_counter() - t0) * 1000
                    rel = [(h["document_id"] == code and h["page_number"] == page) for h in hits]
                    rank = rel.index(True) + 1 if True in rel else None
                    kept = [r for r, h in zip(rel, hits) if h["score"] >= s.min_relevance_score]
                    rows.append({"doc": code, "page": page, "kind": kind, "scope": scope, "q": q, "rank": rank,
                                 "recall5": int(rank is not None), "p5": sum(rel) / 5, "mrr": 1 / rank if rank else 0.0,
                                 "precision_after_threshold": (sum(kept) / len(kept)) if kept else 0.0,
                                 "best_score": info["best_score"], "latency_ms": round(lat, 1)})
    out["rss_mb_after_queries"] = mb()

    def agg(sel):
        n = len(sel)
        return {"n": n, "recall@5": round(sum(r["recall5"] for r in sel) / n, 3), "precision@5": round(sum(r["p5"] for r in sel) / n, 3),
                "mrr": round(sum(r["mrr"] for r in sel) / n, 3),
                "precision_after_threshold": round(sum(r["precision_after_threshold"] for r in sel) / n, 3),
                "hit@1": round(sum(1 for r in sel if r["rank"] == 1) / n, 3)}
    out["retrieval"] = {f"{scope}/{kind}": agg([r for r in rows if r["scope"] == scope and r["kind"] == kind])
                        for scope in ("document", "library") for kind in ("direct", "paraphrase")}
    out["retrieval"]["all"] = agg(rows)
    out["query_latency_ms_p50"] = sorted(r["latency_ms"] for r in rows)[len(rows) // 2]
    out["misses"] = [{k: r[k] for k in ("doc", "page", "kind", "scope", "q", "rank")} for r in rows if r["rank"] != 1]

    # threshold calibration data
    unans = []
    for q in UNANSWERABLE:
        _, info = await rag.retrieve(store, e, user_id="u", query=q, document_id=None, min_score=-1)
        unans.append(info["best_score"])
    ans = [r["best_score"] for r in rows if r["scope"] == "library"]
    out["calibration"] = {"answerable_best_score_min": min(ans), "answerable_best_score_mean": round(sum(ans) / len(ans), 3),
                          "unanswerable_best_score_max": max(unans), "unanswerable_best_score_mean": round(sum(unans) / len(unans), 3),
                          "unanswerable_passing_threshold": sum(1 for x in unans if x >= s.min_relevance_score),
                          "answerable_failing_threshold": sum(1 for x in ans if x < s.min_relevance_score)}

    # pipeline (citation construction + verification) with the deterministic extractive mock
    async def pipeline(llm, max_calls=None, label="mock"):
        res = {"answerable": 0, "answered": 0, "correct": 0, "citation_page_correct": 0, "unanswerable": 0, "rejected": 0, "calls": 0}
        cases = [(c, p, q) for c, _, d in DOCS for p, _, qs in d for _, q in qs]
        unans_cases = list(UNANSWERABLE)
        if max_calls:
            cases = cases[: max(1, (max_calls * 2) // 3)]
            unans_cases = unans_cases[: max(1, max_calls - len(cases))]
        for c, p, q in cases:
            r = await rag.answer_question(store, e, llm, user_id="u", question=q, document_id=c, mode="grounded")
            res["answerable"] += 1; res["calls"] += 1
            if r["status"] == "answered":
                res["answered"] += 1
                res["correct"] += int(any(x.lower() in r["answer"].lower() for x in EXPECT[(c, p)]))
                res["citation_page_correct"] += int(any(ci["page_number"] == p and ci["document_id"] == c for ci in r["citations"]))
        for q in unans_cases:
            r = await rag.answer_question(store, e, llm, user_id="u", question=q, document_id=None, mode="grounded")
            res["unanswerable"] += 1; res["calls"] += 1
            res["rejected"] += int(r["answer"] == NOT_FOUND)
        res["answer_correctness"] = round(res["correct"] / res["answerable"], 3)
        res["citation_accuracy"] = round(res["citation_page_correct"] / max(res["answered"], 1), 3)
        res["unsupported_rejection_rate"] = round(res["rejected"] / res["unanswerable"], 3)
        res["llm"] = label
        return res

    out["pipeline_mock_llm"] = await pipeline(MockLLM(), label="mock (deterministic extractive; measures plumbing, not Gemini)")
    if live:
        from app.llm import GeminiLLM
        if not s.gemini_api_key:
            out["pipeline_live_gemini"] = {"status": "blocked", "reason": "GEMINI_API_KEY not set"}
        else:
            try:
                out["pipeline_live_gemini"] = await pipeline(GeminiLLM(), max_calls=live, label=f"gemini:{s.gemini_model}")
            except Exception as exc:  # noqa: BLE001
                out["pipeline_live_gemini"] = {"status": "failed", "error": str(exc)[:300]}
    else:
        out["pipeline_live_gemini"] = {"status": "not_run", "reason": "run with --live N and GEMINI_API_KEY"}

    (ROOT / "scripts" / "eval_results.json").write_text(json.dumps(out, indent=2))
    print(json.dumps({k: v for k, v in out.items() if k != "misses"}, indent=2))
    print("misses:", json.dumps(out["misses"], indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--live", type=int, default=0)
    asyncio.run(main(ap.parse_args().live))
