import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings

_client: AsyncIOMotorClient | None = None


def get_db():
    global _client
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    if _client is not None:
        try:
            client_loop = _client.get_io_loop()
            if client_loop.is_closed() or (current_loop and client_loop is not current_loop):
                try:
                    _client.close()
                except Exception:
                    pass
                _client = None
        except Exception:
            _client = None

    if _client is None:
        _client = AsyncIOMotorClient(settings.mongodb_uri)

    return _client[settings.mongodb_db_name]


def close_client() -> None:
    global _client
    if _client is not None:
        try:
            _client.close()
        except Exception:
            pass
        _client = None

