import os

os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("INTERNAL_API_TOKEN", "test-internal-token-0123456789abcdef")
os.environ.setdefault("GEMINI_API_KEY", "test-key")
os.environ.setdefault("MONGODB_URI", "")
os.environ.setdefault("HF_HOME", os.path.join(os.path.dirname(__file__), "..", ".cache", "huggingface"))

import re

import pytest
from mongomock_motor import AsyncMongoMockClient

from app import main as app_main
from app.embeddings import Embedder, get_embedder, set_embedder
from app.llm import LLMError, set_llm
from app.store import Store


class FakeLLM:
    """Deterministic stand-in for Gemini. `handler(system, user)` returns a JSON-able object or raises."""
    model = "fake-llm"

    def __init__(self, handler=None):
        self.handler = handler or self.extractive
        self.calls = []

    async def generate(self, system, user, *, json_mode=True, max_output_tokens=4096):
        self.calls.append((system, user))
        import json
        out = self.handler(system, user)
        return out if isinstance(out, str) else json.dumps(out)

    @staticmethod
    def extractive(system, user):
        """Behaves like a faithful model: answers from the best-matching excerpt via word overlap."""
        blocks = re.findall(r'<excerpt ref="(C\d+)"[^>]*>\n(.*?)\n</excerpt>', user, re.S)
        q = user.split("STUDENT QUESTION:")[-1].lower()
        qw = set(re.findall(r"[a-z0-9\-]{4,}", q))
        best = max(blocks, key=lambda b: len(qw & set(re.findall(r"[a-z0-9\-]{4,}", b[1].lower()))), default=None)
        if not best:
            return {"supported": False, "answer": "x", "citations": []}
        sent = re.split(r"(?<=[.!?])\s", best[1])[0]
        return {"supported": True, "answer": sent, "citations": [{"ref": best[0], "quote": sent[:150]}]}


@pytest.fixture(scope="session")
def embedder():
    e = Embedder()
    e.load()
    return e


@pytest.fixture()
def env(embedder):
    """Fresh in-memory Mongo + real embedder + fake LLM, wired into the FastAPI app."""
    client = AsyncMongoMockClient()
    store = Store(client["test_db"])
    app_main.STATE["store"] = store
    from app import rag
    rag._ingest_sem = rag._retrieval_sem = None  # semaphores bind to an event loop; each test gets its own
    set_embedder(embedder)
    llm = FakeLLM()
    set_llm(llm)
    yield type("Env", (), {"store": store, "client": client, "llm": llm, "embedder": embedder})
    app_main.STATE["store"] = None
    set_llm(None)
    set_embedder(None)


HEADERS = lambda uid="user-a": {"X-Internal-Token": os.environ["INTERNAL_API_TOKEN"], "X-User-Id": uid}
