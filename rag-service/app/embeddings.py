"""Single embedding module. Model name, prefixes and tokenizer all derive from settings."""
import os
import threading
import time
from pathlib import Path

import numpy as np

from app.config import get_settings

_cache_root = Path(os.environ.get("HF_HOME", Path(__file__).resolve().parents[1] / ".cache" / "huggingface"))
os.environ.setdefault("HF_HOME", str(_cache_root))
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

BGE_QUERY_INSTRUCTION = "Represent this sentence for searching relevant passages: "


def prefixes_for(model_name: str) -> tuple[str, str]:
    """(query_prefix, passage_prefix) appropriate for the model family."""
    n = model_name.lower()
    if "bge" in n and "m3" not in n:
        return BGE_QUERY_INSTRUCTION, ""
    if "e5" in n:
        return "query: ", "passage: "
    return "", ""


class Embedder:
    def __init__(self, model_name: str | None = None):
        self.model_name = model_name or get_settings().embedding_model
        self.query_prefix, self.passage_prefix = prefixes_for(self.model_name)
        self._model = None
        self._lock = threading.Lock()
        self.load_seconds: float | None = None
        self.dim: int | None = None

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def load(self):
        with self._lock:
            if self._model is None:
                from sentence_transformers import SentenceTransformer
                t0 = time.perf_counter()
                self._model = SentenceTransformer(self.model_name, device="cpu")
                self.load_seconds = round(time.perf_counter() - t0, 2)
                self.dim = int(self._model.get_sentence_embedding_dimension())
        return self._model

    @property
    def max_tokens(self) -> int:
        return int(self.load().max_seq_length) - 2  # room for [CLS]/[SEP]

    def hf_tokenizer(self):
        return self.load().tokenizer

    def embed_passages(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 0), dtype=np.float32)
        m = self.load()
        v = m.encode([self.passage_prefix + t for t in texts], normalize_embeddings=True,
                     batch_size=32, show_progress_bar=False)
        return np.asarray(v, dtype=np.float32)

    def embed_query(self, text: str) -> np.ndarray:
        m = self.load()
        v = m.encode(self.query_prefix + text, normalize_embeddings=True, show_progress_bar=False)
        return np.asarray(v, dtype=np.float32)


_embedder: Embedder | None = None


def get_embedder() -> Embedder:
    global _embedder
    if _embedder is None:
        _embedder = Embedder()
    return _embedder


def set_embedder(e: Embedder | None) -> None:
    """Test hook."""
    global _embedder
    _embedder = e
