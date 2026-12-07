"""Internal service authentication.

The Express API authenticates end users (JWT) and then calls this service with a
shared secret plus the verified user id. This service never trusts a user id that
arrives without the shared secret.
"""
import hmac

from fastapi import Header, HTTPException

from app.config import get_settings


def require_internal_user(
    x_internal_token: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
) -> str:
    expected = get_settings().internal_api_token
    if not expected:
        raise HTTPException(503, {"code": "service_misconfigured", "message": "INTERNAL_API_TOKEN is not configured"})
    if not x_internal_token or not hmac.compare_digest(x_internal_token.encode(), expected.encode()):
        raise HTTPException(401, {"code": "unauthorized", "message": "Invalid internal token"})
    if not x_user_id or len(x_user_id) > 64 or not x_user_id.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(400, {"code": "bad_user", "message": "Missing or invalid X-User-Id"})
    return x_user_id
