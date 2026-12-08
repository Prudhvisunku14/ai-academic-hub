"""Peak-memory and latency profile of the RAG service under representative workloads.

Starts the real service (uvicorn, separate process, mock LLM so no API quota is used) against a
real MongoDB and samples the whole process tree's resident memory every 100 ms.

    MONGODB_URI=mongodb://127.0.0.1:27099/memprof python scripts/memory_profile.py

Writes scripts/memory_results.json. Requires the dev requirements (psutil, reportlab, httpx).
"""
import asyncio
import io
import json
import os
import random
import subprocess
import sys
import threading
import time
from pathlib import Path

import httpx
import psutil

ROOT = Path(__file__).resolve().parents[1]
PORT = int(os.environ.get("MEMPROF_PORT", "8077"))
BASE = f"http://127.0.0.1:{PORT}"
TOKEN = "memprof-internal-token-0123456789abcdef"
H = lambda uid="mem-user": {"X-Internal-Token": TOKEN, "X-User-Id": uid}

WORDS = ("reactor coolant turbine isotope membrane catalyst lattice enzyme protein theorem integral vector "
         "matrix photon neutron entropy enthalpy osmosis mitosis genome algorithm compiler latency throughput "
         "bandwidth spectrum torque inertia momentum velocity friction density viscosity").split()


def dense_pdf(pages: int, seed: int = 1) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    rnd = random.Random(seed)
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    for p in range(pages):
        t = c.beginText(40, 800)
        t.setFont("Helvetica", 8)
        for _ in range(85):  # ~85 lines x ~110 chars: a densely printed page
            t.textLine(" ".join(rnd.choice(WORDS) for _ in range(14)) + f" ref{p}.")
        c.drawText(t)
        c.showPage()
    c.save()
    return buf.getvalue()


def image_heavy_pdf(target_mb: float, pages: int = 40) -> bytes:
    """Large byte size with little text: incompressible noise images + a line of text per page."""
    import numpy as np
    from PIL import Image
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas
    side = int(((target_mb * 1024 * 1024) / pages / 3) ** 0.5)
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    rng = np.random.default_rng(0)
    for p in range(pages):
        img = Image.fromarray(rng.integers(0, 255, (side, side, 3), dtype=np.uint8))
        c.drawImage(ImageReader(img), 40, 300, 500, 500)
        c.drawString(40, 200, f"Figure {p}: the reactor coolant spectrum measured on page {p + 1}.")
        c.showPage()
    c.save()
    return buf.getvalue()


class Sampler(threading.Thread):
    def __init__(self, pid):
        super().__init__(daemon=True)
        self.proc = psutil.Process(pid)
        self.peak = 0.0
        self.current = 0.0
        self.stop_flag = False

    def tree_rss(self):
        total = 0
        for p in [self.proc, *self.proc.children(recursive=True)]:
            try:
                total += p.memory_info().rss
            except psutil.Error:
                pass
        return total / 1024 / 1024

    def run(self):
        while not self.stop_flag:
            self.current = self.tree_rss()
            self.peak = max(self.peak, self.current)
            time.sleep(0.1)

    def reset_peak(self):
        self.peak = self.current


async def main():
    mongo = os.environ.get("MONGODB_URI", "mongodb://127.0.0.1:27099/memprof")
    env = {**os.environ, "ENVIRONMENT": "test", "LLM_PROVIDER": "mock", "INTERNAL_API_TOKEN": TOKEN,
           "MONGODB_URI": mongo, "GEMINI_API_KEY": "", "PYTHONUNBUFFERED": "1",
           # local timing is not what this measures; keep the budget out of the way
           "INGEST_BUDGET_SECONDS": os.environ.get("INGEST_BUDGET_SECONDS", "1800"),
           "INGEST_QUEUE_WAIT_SECONDS": "1800"}
    t_start = time.perf_counter()
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(PORT), "--workers", "1"],
                           cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    sampler = Sampler(srv.pid)
    sampler.start()
    results: dict = {"platform": sys.platform, "python": sys.version.split()[0], "phases": {}}
    try:
        async with httpx.AsyncClient(base_url=BASE, timeout=600) as c:
            for _ in range(600):
                try:
                    if (await c.get("/ready")).status_code in (200, 503):
                        r = await c.get("/ready")
                        if r.json()["checks"]["embedding_model"]:
                            break
                except httpx.HTTPError:
                    pass
                await asyncio.sleep(0.2)
            results["cold_start_seconds"] = round(time.perf_counter() - t_start, 2)
            await asyncio.sleep(1.5)
            results["idle_mb"] = round(sampler.current, 1)

            async def phase(name, coro):
                sampler.reset_peak()
                t0 = time.perf_counter()
                out = await coro
                results["phases"][name] = {"seconds": round(time.perf_counter() - t0, 2),
                                           "peak_mb": round(sampler.peak, 1), **(out or {})}
                print(name, results["phases"][name], flush=True)

            async def ingest(data, doc_id, uid="mem-user"):
                r = await c.post("/ingest/pdf", headers=H(uid), data={"title": doc_id, "document_id": doc_id},
                                 files={"file": (doc_id + ".pdf", data, "application/pdf")})
                return r

            huge = dense_pdf(300)          # max page count, far above the chunk cap -> must be refused
            big = dense_pdf(int(os.environ.get("MEMPROF_BIG_PAGES", "100")))
            heavy = image_heavy_pdf(14.8)  # generator overshoots ~1.25x -> ~18.5 MB, just under the 20 MB limit
            mid = dense_pdf(15, seed=2)

            async def p_huge():
                r = await ingest(huge, "huge300")
                return {"status": r.status_code, "code": r.json().get("detail", {}).get("code"),
                        "pdf_mb": round(len(huge) / 2**20, 2)}

            async def p_big():
                r = await ingest(big, "big300")
                j = r.json()
                return {"status": r.status_code, "pdf_mb": round(len(big) / 2**20, 2), "pages": j.get("page_count"),
                        "chunks": j.get("chunk_count")}

            async def p_heavy():
                r = await ingest(heavy, "heavy")
                return {"status": r.status_code, "pdf_mb": round(len(heavy) / 2**20, 2),
                        "chunks": r.json().get("chunk_count")}

            async def p_concurrent():
                rs = await asyncio.gather(*[ingest(mid, f"conc{i}", uid=f"u{i}") for i in range(4)])
                return {"statuses": [r.status_code for r in rs], "pdf_mb": round(len(mid) / 2**20, 2)}

            async def p_repeat():
                st = [(await ingest(mid, "repeat")).status_code for _ in range(5)]
                return {"statuses": st}

            async def p_queries():
                qs = [f"What does the {w} measurement on page ref{i} describe?" for i, w in enumerate(WORDS[:20])]
                t = []

                async def one(q):
                    t0 = time.perf_counter()
                    r = await c.post("/query", headers=H(), json={"question": q, "document_id": "big300"})
                    t.append(time.perf_counter() - t0)
                    return r.status_code
                st = await asyncio.gather(*[one(q) for q in qs])
                t.sort()
                return {"statuses_ok": st.count(200), "n": len(st), "p50_s": round(t[len(t) // 2], 3),
                        "max_s": round(t[-1], 3)}

            async def p_generate():
                a = await c.post("/summarize", headers=H(), json={"document_id": "big300"})
                b = await c.post("/generate-quiz", headers=H(), json={"document_id": "big300", "count": 5})
                d = await c.post("/generate-flashcards", headers=H(), json={"document_id": "big300", "count": 6})
                return {"statuses": [a.status_code, b.status_code, d.status_code]}

            await phase("refuse_dense_300_pages_over_chunk_cap", p_huge())
            await phase("ingest_dense_large_pdf", p_big())
            await phase("ingest_image_heavy_near_20mb_limit", p_heavy())
            await phase("ingest_4_concurrent_15_pages", p_concurrent())
            await phase("reupload_same_doc_x5", p_repeat())
            await phase("queries_20_concurrent_over_large_pdf", p_queries())
            await phase("summary_quiz_flashcards_large_pdf", p_generate())
            ready = (await c.get("/ready")).json()
            results["ready_memory_field"] = ready.get("memory_mb")
            results["settings"] = {k: env.get(k, "default") for k in ("EMBED_MEM_ARENA", "EMBED_BATCH_SIZE",
                                                                         "EMBED_THREADS", "MAX_CONCURRENT_RETRIEVALS")}
            for d in ["big300", "heavy", "repeat"] + [f"conc{i}" for i in range(4)]:
                uid = f"u{d[-1]}" if d.startswith("conc") else "mem-user"
                await c.delete(f"/documents/{d}", headers=H(uid))
    finally:
        results["overall_peak_mb"] = round(max([results.get("idle_mb", 0)] +
                                               [p["peak_mb"] for p in results["phases"].values()]), 1)
        sampler.stop_flag = True
        srv.terminate()
        srv.wait(timeout=20)
    out = ROOT / "scripts" / os.environ.get("MEMPROF_OUT", "memory_results.json")
    out.write_text(json.dumps(results, indent=2))
    print(json.dumps({k: v for k, v in results.items() if k != "phases"}, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
