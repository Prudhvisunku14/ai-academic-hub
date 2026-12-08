"""Deterministic offline stand-in for Gemini. TEST ENVIRONMENT ONLY.

Selected with LLM_PROVIDER=mock and refused at startup when ENVIRONMENT=production.
It answers extractively from the excerpts it is given (like a perfectly faithful model),
which lets the whole stack (browser -> Express -> RAG -> MongoDB) be exercised without
network access. It is never a fallback for a failing Gemini call.
"""
import json
import re

WORD = re.compile(r"[a-z0-9\-]{4,}")


def _blocks(user: str):
    return re.findall(r'<excerpt ref="(C\d+)"[^>]*>\n(.*?)\n</excerpt>', user, re.S)


def _first_sentence(text: str) -> str:
    text = re.sub(r"^Section \d+\s+", "", text.strip())
    return re.split(r"(?<=[.!?])\s", text)[0]


class MockLLM:
    model = "mock-llm (test only)"

    async def generate(self, system, user, *, json_mode=True, max_output_tokens=4096) -> str:
        blocks = _blocks(user)
        if "ANSWERS STRICTLY" in system.upper() or "answers STRICTLY" in system:
            q = user.split("STUDENT QUESTION:")[-1].lower()
            qw = set(WORD.findall(q))
            best = max(blocks, key=lambda b: len(qw & set(WORD.findall(b[1].lower()))), default=None)
            overlap = len(qw & set(WORD.findall(best[1].lower()))) if best else 0
            if not best or overlap < 2:
                return json.dumps({"supported": False, "answer": "Information not found in the uploaded document.", "citations": []})
            sent = _first_sentence(best[1])
            return json.dumps({"supported": True, "answer": sent, "citations": [{"ref": best[0], "quote": sent[:150]}]})
        if "general knowledge" in system:
            return json.dumps({"answer": "General answer (mock)."})
        n = int(m.group(1)) if (m := re.search(r"exactly (\d+) items", user)) else 3
        if "multiple-choice" in system:
            out = []
            for i in range(n):
                ref, text = blocks[i % len(blocks)]
                s = _first_sentence(text)
                out.append({"question": f"Which statement is made in the document? ({i + 1})", "options": [s[:140], f"Unrelated option {i}a", f"Unrelated option {i}b", f"Unrelated option {i}c"],
                            "answer_index": 0, "explanation": "Stated in the document.", "topic": "General", "ref": ref, "evidence_quote": s[:120]})
            return json.dumps({"questions": out})
        if "flashcards" in system:
            out = []
            for i in range(n):
                ref, text = blocks[i % len(blocks)]
                s = _first_sentence(text)
                out.append({"question": f"What does the document state? ({i + 1})", "answer": s, "category": "Facts", "ref": ref, "evidence_quote": s[:120]})
            return json.dumps({"flashcards": out})
        if "PARTIAL NOTES" in user or "merge partial notes" in system:
            return json.dumps({"short_summary": "Summary (mock).", "detailed_notes": ["Note"], "important_exam_points": ["Point"]})
        if "condense" in system:
            return json.dumps({"notes": [_first_sentence(b[1]) for b in blocks[:3]]})
        return json.dumps({"short_summary": "Summary (mock).", "detailed_notes": [_first_sentence(b[1]) for b in blocks[:5]],
                           "important_exam_points": [_first_sentence(b[1]) for b in blocks[:3]]})
