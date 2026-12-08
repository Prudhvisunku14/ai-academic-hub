"""Central configuration. Every tunable comes from the environment."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    environment: str = "development"

    # Internal auth: shared secret between the Express API and this service.
    internal_api_token: str = ""

    # Gemini
    gemini_api_key: str = ""
    gemini_model: str = "gemini-flash-latest"
    llm_timeout_seconds: int = 60
    llm_provider: str = "gemini"  # "mock" is for the test environment only

    # MongoDB Atlas (durable source of truth for documents, chunks, embeddings)
    mongodb_uri: str = ""
    mongodb_db_name: str = "academic_hub"

    # Embeddings / chunking (chunk sizes are in TOKENS of the embedding model's tokenizer)
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    chunk_size: int = Field(default=220, ge=32, le=480)
    chunk_overlap: int = Field(default=40, ge=0)
    embed_batch_size: int = Field(default=8, ge=1, le=64)   # bounds activation memory per inference
    embed_threads: int = Field(default=1, ge=1, le=16)
    # ORT memory arena: ~1.4x faster but measured +250 MB resident (scripts/memory_profile.py), which
    # does not fit a 512 MB instance. Off by default.
    embed_mem_arena: bool = False

    # Concurrency (protects a 512 MB instance): ingestion is CPU+memory heavy, so it is serialised;
    # a request that cannot start within the wait gets 503 `busy` instead of piling up in memory.
    max_concurrent_ingests: int = Field(default=1, ge=1, le=8)
    max_concurrent_retrievals: int = Field(default=4, ge=1, le=64)
    ingest_queue_wait_seconds: int = Field(default=90, ge=1)
    # Ingestion must finish (and persist) within this budget or nothing is written. The API's HTTP
    # timeout is set above it, so a document is never indexed after the API has given up on it.
    ingest_budget_seconds: int = Field(default=240, ge=10)
    max_chunks: int = Field(default=1500, ge=10)

    # Retrieval
    top_k: int = Field(default=5, ge=1, le=20)
    min_relevance_score: float = 0.5   # question answering (second gate: LLM support + verified quote)
    topic_min_score: float = 0.62      # short topic keywords score higher noise; stricter gate

    # Limits
    max_upload_mb: int = 20
    max_pages: int = 300
    max_question_chars: int = 1000
    max_hint_chars: int = 400

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def _check(self):
        if self.chunk_overlap >= self.chunk_size:
            raise ValueError("CHUNK_OVERLAP must be smaller than CHUNK_SIZE")
        return self

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    def startup_errors(self) -> list[str]:
        """Configuration problems that must stop the service from starting in production."""
        errors = []
        if self.is_production and self.llm_provider != "gemini":
            errors.append("LLM_PROVIDER must be gemini in production")
        if not self.internal_api_token or len(self.internal_api_token) < 24:
            errors.append("INTERNAL_API_TOKEN must be set (>= 24 chars)")
        if not self.mongodb_uri:
            errors.append("MONGODB_URI is not set")
        if not self.gemini_api_key and self.llm_provider == "gemini":
            errors.append("GEMINI_API_KEY is not set")
        return errors


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
