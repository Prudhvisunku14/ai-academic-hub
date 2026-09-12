from pathlib import Path
from supabase import create_client, Client
from app.config import settings

_client: Client | None = None
_local_upload_dir = Path(__file__).resolve().parents[2] / "uploads"
_local_upload_dir.mkdir(parents=True, exist_ok=True)


_client_init_failed = False


def get_client() -> Client | None:
    global _client, _client_init_failed
    if _client_init_failed:
        return None
    if _client is None:
        try:
            if not settings.supabase_url or not settings.supabase_service_key:
                _client_init_failed = True
                return None
            _client = create_client(settings.supabase_url, settings.supabase_service_key)
        except Exception as exc:
            print(f"[Supabase Storage] Client init failed, falling back to local files: {exc}")
            _client_init_failed = True
            _client = None
    return _client


def upload_pdf(path: str, file_bytes: bytes) -> str:
    """Uploads a PDF to the configured Supabase Storage bucket. Returns the storage path."""
    client = get_client()
    if not client:
        local_path = _local_upload_dir / Path(path).name
        local_path.write_bytes(file_bytes)
        print(f"[Supabase Storage] Saved locally at {local_path}")
        return str(local_path)

    try:
        client.storage.from_(settings.supabase_bucket).upload(
            path,
            file_bytes,
            {"content-type": "application/pdf", "upsert": "true"},
        )
    except Exception as exc:
        local_path = _local_upload_dir / Path(path).name
        local_path.write_bytes(file_bytes)
        print(f"[Supabase Storage] Upload failed, saved locally instead: {exc}")
        return str(local_path)

    return path


def download_pdf(path: str) -> bytes:
    local_path = _local_upload_dir / Path(path).name
    if local_path.exists():
        return local_path.read_bytes()
    client = get_client()
    if not client:
        raise FileNotFoundError(f"PDF not found locally: {path}")
    return client.storage.from_(settings.supabase_bucket).download(path)


def get_public_url(path: str) -> str:
    client = get_client()
    if not client:
        return str(_local_upload_dir / Path(path).name)
    return client.storage.from_(settings.supabase_bucket).get_public_url(path)
