from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    gemini_api_key: str

    mongodb_uri: str
    mongodb_db_name: str = "student_app"

    supabase_url: str
    supabase_service_key: str
    supabase_bucket: str = "pdfs"

    gemini_model: str = "gemini-flash-latest"
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    chunk_size: int = 2800
    chunk_overlap: int = 400

    port: int = 8001

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
