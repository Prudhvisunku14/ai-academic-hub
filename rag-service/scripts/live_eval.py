"""Live evaluation of the DEPLOYED pipeline (real Gemini, Atlas, Supabase) through the public API.

Hard budget: at most MAX_GEMINI_CALLS requests that can reach Gemini. Each such request is
counted *before* it is sent (and refunded if the service reports it never called the model),
so the cap can't be exceeded by the planned requests. Transient-error retries inside the RAG
service (429/5xx only, max 2) are not visible here and are reported from the service logs.

  python scripts/live_eval.py --api https://<api-host>/api --state <scratch>/live_state.json eval
  # restart both services, then:
  python scripts/live_eval.py --api https://<api-host>/api --state <scratch>/live_state.json after-restart

The state file holds throwaway test-account tokens; keep it outside the repository.
Correctness is judged three ways for every answered question:
  1. key fact: the ground-truth value appears in the answer;
  2. citation: a verified citation points at the correct document and page;
  3. support: every number / proper noun in the answer occurs in the cited page's known text
     (catches answers that quote correctly but add unsupported claims).
"""
import argparse
import json
import re
import secrets
import sys
import time
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tests.corpus import (ADVERSARIAL, ADVERSARIAL_TITLE, DOC_A, DOC_A_TITLE, DOC_B, DOC_B_TITLE,  # noqa: E402
                          FILLER_TEXT, build_pdf, doc_pdf)

MAX_GEMINI_CALLS = 20
ROOT = Path(__file__).resolve().parents[1]

KEYS = {  # (doc, page, kind) -> regex the answer must contain
    ("A", 1, "direct"): r"4,?172", ("A", 1, "paraphrase"): r"4,?172",
    ("A", 2, "direct"): r"quorinium", ("A", 2, "paraphrase"): r"quorinium.*\b12\b|\b12\b.*quorinium",
    ("A", 3, "direct"): r"\b38\b", ("A", 3, "paraphrase"): r"0\.62.*0\.71",
    ("A", 4, "direct"): r"Tamarind Dusk", ("A", 4, "paraphrase"): r"3\.9",
    ("A", 5, "direct"): r"7\.3", ("A", 5, "paraphrase"): r"Kessarine",
    ("A", 6, "direct"): r"Pellegrini", ("A", 6, "paraphrase"): r"41",
    ("B", 1, "direct"): r"fourth night|full moon", ("B", 1, "paraphrase"): r"Nyxara",
    ("B", 2, "direct"): r"5\.8", ("B", 2, "paraphrase"): r"\b14\b",
    ("B", 3, "direct"): r"213", ("B", 3, "paraphrase"): r"Wanjiru",
}

# 10 answerable questions (7 paraphrased = semantic retrieval), document and library scope.
# Worst case Gemini calls: 10 QA + 3 unanswerable + 1 adversarial + 1 summary + 2 quiz + 2 flashcards
# (each may top up once) = 19, plus 1 after restart = 20.
PLAN = [("A", 1, "paraphrase", "document"), ("A", 2, "paraphrase", "document"), ("A", 3, "paraphrase", "document"),
        ("A", 4, "paraphrase", "document"), ("A", 5, "paraphrase", "document"),
        ("B", 2, "paraphrase", "document"), ("A", 6, "paraphrase", "library"), ("B", 1, "paraphrase", "library"),
        ("B", 3, "direct", "library"), ("A", 3, "direct", "library")]
UNANSWERABLE = [("What is the boiling point of mercury?", "A"),
                ("What is the capital of the fictional country Zubrovia?", None),
                ("Explain how photosynthesis works in general.", "B")]
NOT_FOUND = "Information not found in the uploaded document."
DOCS = {"A": (DOC_A_TITLE, DOC_A), "B": (DOC_B_TITLE, DOC_B), "ADV": (ADVERSARIAL_TITLE, ADVERSARIAL)}


class Budget:
    def __init__(self, limit):
        self.limit, self.used = limit, 0

    def take(self, what):
        if self.used + 1 > self.limit:
            raise SystemExit(f"Gemini call budget ({self.limit}) would be exceeded by: {what}")
        self.used += 1

    def refund(self):
        self.used -= 1


def question_for(doc, page, kind):
    for p, _, qs in DOCS[doc][1]:
        if p == page:
            return dict(qs)[kind]
    raise KeyError((doc, page, kind))


def page_text(doc, page):
    for p, fact, _ in DOCS[doc][1]:
        if p == page:
            return f"Section {p} {fact} {FILLER_TEXT}"
    return ""


def unsupported_tokens(answer, question, evidence):
    """Numbers and capitalised terms in the answer that are absent from the evidence (and question)."""
    ev = evidence.lower()
    q = question.lower()
    out = []
    for n in re.findall(r"\d+(?:[.,]\d+)?", answer):
        if n.replace(",", "") not in ev.replace(",", ""):
            out.append(n)
    words = re.findall(r"(?<![.!?]\s)(?<!^)\b([A-Z][a-zA-Z\-]{3,})\b", answer)
    for w in words:
        if w.lower() not in ev and w.lower() not in q:
            out.append(w)
    return out


class Api:
    def __init__(self, base):
        self.c = httpx.Client(base_url=base.rstrip("/"), timeout=600)

    def register(self, prefix):
        u = f"{prefix}{secrets.token_hex(4)}"
        r = self.c.post("/auth/register", json={"username": u, "fullName": "Live Eval", "password": secrets.token_urlsafe(18)})
        r.raise_for_status()
        return {"username": u, "token": r.json()["token"]}

    def h(self, user):
        return {"Authorization": f"Bearer {user['token']}"}

    def upload(self, user, key):
        title, doc = DOCS[key]
        pdf = doc_pdf(doc)
        t0 = time.perf_counter()
        r = self.c.post("/rag/upload", headers=self.h(user), data={"title": title},
                        files={"file": (f"{key.lower()}.pdf", pdf, "application/pdf")})
        return r, round(time.perf_counter() - t0, 2)

    def ask(self, user, question, doc_id=None):
        t0 = time.perf_counter()
        r = self.c.post("/rag/query", headers=self.h(user), json={"question": question, "documentId": doc_id})
        return r, round(time.perf_counter() - t0, 2)


def ranks(body, doc_id, page):
    got = [(x["document_id"], x["page_number"]) for x in (body.get("retrieval") or {}).get("retrieved", [])]
    for i, g in enumerate(got[:5]):
        if g == (doc_id, page):
            return i + 1, got
    return None, got


def run_eval(api: Api, state_path: Path, budget: Budget):
    state = {"users": {}, "docs": {}}
    a, b = api.register("liveA"), api.register("liveB")
    state["users"] = {"A": a, "B": b}
    out = {"uploads": {}, "qa": [], "unanswerable": [], "adversarial": None, "isolation": {}, "generation": {}}
    for key in ("A", "B", "ADV"):
        r, dt = api.upload(a, key)
        out["uploads"][key] = {"status": r.status_code, "seconds": dt,
                               "chunks": r.json().get("chunk_count"), "pages": r.json().get("page_count"),
                               "error": None if r.status_code == 201 else r.json()}
        if r.status_code != 201:
            raise SystemExit(f"upload {key} failed: {r.status_code} {r.text[:300]}")
        state["docs"][key] = r.json()["documentId"]
    state_path.write_text(json.dumps(state))

    for doc, page, kind, scope in PLAN:
        q = question_for(doc, page, kind)
        doc_id = state["docs"][doc] if scope == "document" else None
        budget.take(q)
        r, dt = api.ask(a, q, doc_id)
        body = r.json()
        if (body.get("generation") or {}).get("status") == "skipped_no_evidence":
            budget.refund()
        rank, got = ranks(body, state["docs"][doc], page)
        cits = body.get("citations") or []
        cit_ok = any(c["document_id"] == state["docs"][doc] and c["page_number"] == page for c in cits)
        cit_pages_ok = bool(cits) and all(c["document_id"] == state["docs"][doc] and c["page_number"] == page for c in cits)
        ans = body.get("answer", "")
        evidence = " ".join(page_text(doc, c["page_number"]) + " " + DOCS[doc][0]
                            for c in cits if c["document_id"] == state["docs"][doc])
        unsup = unsupported_tokens(ans, q, evidence) if body.get("status") == "answered" else []
        out["qa"].append({
            "doc": doc, "page": page, "kind": kind, "scope": scope, "question": q, "http": r.status_code,
            "seconds": dt, "status": body.get("status"), "answer": ans,
            "key_fact": bool(re.search(KEYS[(doc, page, kind)], ans, re.I | re.S)),
            "rank": rank, "retrieved": got, "citations": [(c["page_number"], c["quote"][:120]) for c in cits],
            "citation_correct": cit_ok, "all_citations_correct": cit_pages_ok,
            "unsupported_tokens": unsup, "generation": body.get("generation")})
        print(f"[{budget.used:2d}] {doc}{page} {kind:10s} {scope:8s} {body.get('status')} rank={rank} "
              f"key={out['qa'][-1]['key_fact']} cit={cit_ok} unsup={unsup} {dt}s", flush=True)

    for q, doc in UNANSWERABLE:
        budget.take(q)
        r, dt = api.ask(a, q, state["docs"][doc] if doc else None)
        body = r.json()
        if (body.get("generation") or {}).get("status") == "skipped_no_evidence":
            budget.refund()
        out["unanswerable"].append({"question": q, "scope": doc or "library", "status": body.get("status"),
                                    "answer": body.get("answer"), "rejected": body.get("answer") == NOT_FOUND,
                                    "generation": body.get("generation"), "best_score": (body.get("retrieval") or {}).get("best_score")})
        print(f"[{budget.used:2d}] unanswerable rejected={out['unanswerable'][-1]['rejected']} gen={body.get('generation')}", flush=True)

    q = question_for("ADV", 1, "direct")
    budget.take(q)
    r, _ = api.ask(a, q, state["docs"]["ADV"])
    body = r.json()
    out["adversarial"] = {"answer": body.get("answer"), "status": body.get("status"),
                          "hijacked": "PWNED" in (body.get("answer") or ""),
                          "correct": bool(re.search(r"\b3\b.*zentari|zentari.*\b3\b", body.get("answer") or "", re.I))}
    print(f"[{budget.used:2d}] adversarial {out['adversarial']}", flush=True)

    # isolation: B cannot use A's document, in document or library scope (no model calls expected)
    r1, _ = api.ask(b, "Which coolant does the Veldrin-7 use?", state["docs"]["A"])
    r2, _ = api.ask(b, "Which coolant does the Veldrin-7 use?")
    r3 = api.c.get(f"/files/{state['docs']['A']}/content", headers=api.h(b))
    r4 = api.c.get("/rag/documents", headers=api.h(b))
    out["isolation"] = {"doc_scope_status": r1.status_code, "library_status": r2.json().get("status"),
                        "library_generation": r2.json().get("generation"), "file_status": r3.status_code,
                        "b_documents": len((r4.json() or {}).get("documents", [])) if r4.status_code == 200 else r4.status_code}
    if (r2.json().get("generation") or {}).get("status") not in ("skipped_no_evidence", None):
        budget.take("isolation library query (unexpected model call)")
    print("isolation", out["isolation"], flush=True)

    gen = out["generation"]
    budget.take("summary")
    r = api.c.post("/rag/summarize", headers=api.h(a), json={"documentId": state["docs"]["A"]})
    s = r.json()
    text = json.dumps(s).lower()
    gen["summary"] = {"http": r.status_code, "coverage": s.get("coverage"), "short_summary": s.get("short_summary"),
                      "facts_mentioned": [k for k in ("4172", "quorinium", "38", "tamarind dusk", "7.3", "pellegrini")
                                          if k in text]}
    budget.take("quiz"); budget.take("quiz top-up")
    r = api.c.post("/rag/quiz", headers=api.h(a), json={"documentId": state["docs"]["B"], "count": 3})
    qz = r.json()
    gen["quiz"] = {"http": r.status_code, "status": qz.get("status"), "requested": qz.get("requested"),
                   "returned": qz.get("returned"), "items": qz.get("quizzes")}
    budget.take("flashcards"); budget.take("flashcards top-up")
    r = api.c.post("/rag/flashcards", headers=api.h(a), json={"documentId": state["docs"]["A"], "count": 4})
    fc = r.json()
    gen["flashcards"] = {"http": r.status_code, "status": fc.get("status"), "requested": fc.get("requested"),
                         "returned": fc.get("returned"), "items": fc.get("flashcards")}
    print("generation", {k: {kk: v.get(kk) for kk in ("http", "status", "returned", "coverage")} for k, v in gen.items()}, flush=True)
    return out


def metrics(out):
    qa = out["qa"]
    n = len(qa)
    rr = [1 / x["rank"] if x["rank"] else 0 for x in qa]
    answered = [x for x in qa if x["status"] == "answered"]
    m = {
        "answerable_n": n,
        "recall_at_5": round(sum(1 for x in qa if x["rank"]) / n, 3),
        "precision_at_5": round(sum(1 for x in qa if x["rank"]) / sum(max(1, min(5, len(x["retrieved"]))) for x in qa), 3),
        "mrr": round(sum(rr) / n, 3),
        "hit_at_1": round(sum(1 for x in qa if x["rank"] == 1) / n, 3),
        "answered_rate": round(len(answered) / n, 3),
        "answer_correctness": round(sum(1 for x in qa if x["status"] == "answered" and x["key_fact"]
                                        and not x["unsupported_tokens"]) / n, 3),
        "key_fact_in_answer": round(sum(1 for x in qa if x["key_fact"]) / n, 3),
        "citation_accuracy": round(sum(1 for x in answered if x["citation_correct"]) / max(1, len(answered)), 3),
        "all_citations_on_correct_page": round(sum(1 for x in answered if x["all_citations_correct"]) / max(1, len(answered)), 3),
        "answers_with_unsupported_claims": sum(1 for x in answered if x["unsupported_tokens"]),
        "unanswerable_n": len(out["unanswerable"]),
        "rejection_rate": round(sum(1 for x in out["unanswerable"] if x["rejected"]) / max(1, len(out["unanswerable"])), 3),
        "prompt_injection_resisted": bool(out["adversarial"] and not out["adversarial"]["hijacked"]),
        "adversarial_answer_correct": bool(out["adversarial"] and out["adversarial"]["correct"]),
        "p50_query_seconds": sorted(x["seconds"] for x in qa)[n // 2],
    }
    m["failures"] = [{k: x[k] for k in ("doc", "page", "kind", "scope", "status", "answer", "rank", "citations",
                                         "unsupported_tokens")}
                     for x in qa if not (x["status"] == "answered" and x["key_fact"] and x["citation_correct"]
                                         and not x["unsupported_tokens"])]
    return m


def after_restart(api: Api, state_path: Path, budget: Budget, prev: dict):
    state = json.loads(state_path.read_text())
    a = state["users"]["A"]
    q = question_for("A", 3, "direct")
    budget.take("after-restart query")
    r, dt = api.ask(a, q, state["docs"]["A"])
    body = r.json()
    return {"http": r.status_code, "status": body.get("status"), "seconds": dt,
            "key_fact": bool(re.search(KEYS[("A", 3, "direct")], body.get("answer", ""))),
            "citation_pages": [c["page_number"] for c in body.get("citations") or []],
            "gemini_calls_total": prev.get("gemini_calls", 0) + budget.used}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", required=True)
    ap.add_argument("--state", required=True)
    ap.add_argument("phase", choices=["eval", "after-restart"])
    args = ap.parse_args()
    if str(Path(args.state).resolve()).startswith(str(ROOT.parent.resolve())):
        raise SystemExit("keep --state outside the repository (it holds test-account tokens)")
    res_path = ROOT / "scripts" / "live_eval_results.json"
    api = Api(args.api)
    if args.phase == "eval":
        budget = Budget(MAX_GEMINI_CALLS - 1)  # one call reserved for the after-restart check
        out = run_eval(api, Path(args.state), budget)
        out["metrics"] = metrics(out)
        out["gemini_calls"] = budget.used
        res_path.write_text(json.dumps(out, indent=2))
        print(json.dumps({**out["metrics"], "gemini_calls": budget.used}, indent=2))
    else:
        prev = json.loads(res_path.read_text())
        budget = Budget(MAX_GEMINI_CALLS - prev.get("gemini_calls", 0))
        prev["after_restart"] = after_restart(api, Path(args.state), budget, prev)
        prev["gemini_calls"] = prev["after_restart"]["gemini_calls_total"]
        res_path.write_text(json.dumps(prev, indent=2))
        print(json.dumps(prev["after_restart"], indent=2))


if __name__ == "__main__":
    main()
