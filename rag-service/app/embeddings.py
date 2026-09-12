import os
from pathlib import Path
from functools import lru_cache
from app.config import settings

cache_root = Path(__file__).resolve().parents[2] / ".cache" / "huggingface"
cache_root.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("HF_HOME", str(cache_root))
os.environ.setdefault("SENTENCE_TRANSFORMERS_HOME", str(cache_root))
os.environ.setdefault("TRANSFORMERS_CACHE", str(cache_root / "transformers"))

from sentence_transformers import SentenceTransformer


@lru_cache(maxsize=1)
def get_model() -> SentenceTransformer:
    # Loaded once per process. First call is slow (downloads weights), later calls are fast.
    return SentenceTransformer(settings.embedding_model)


def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    model = get_model()
    # bge models expect this prefix for retrieval passages
    prefixed = [f"passage: {t}" for t in texts]
    vectors = model.encode(prefixed, normalize_embeddings=True)
    return vectors.tolist()


def embed_query(query: str) -> list[float]:
    model = get_model()
    # bge models expect this prefix for queries specifically (different from passages)
    vector = model.encode(f"query: {query}", normalize_embeddings=True)
    return vector.tolist()
