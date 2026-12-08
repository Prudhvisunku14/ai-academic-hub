"""The ONE Gemini client of the RAG service. Failures raise LLMError; nothing is faked."""
import asyncio
import json
import logging
import re
import time
from typing import Protocol

from app.config import get_settings

log = logging.getLogger("rag.llm")


class LLMError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class LLM(Protocol):
    model: str

    async def generate(self, system: str, user: str, *, json_mode: bool = True,
                       max_output_tokens: int = 4096) -> str: ...


class GeminiLLM:
    def __init__(self):
        s = get_settings()
        self.model = s.gemini_model
        self._key = s.gemini_api_key
        self._timeout = s.llm_timeout_seconds
        self._client = None

    def _get_client(self):
        if not self._key:
            raise LLMError("llm_not_configured", "GEMINI_API_KEY is not configured.")
        if self._client is None:
            from google import genai
            from google.genai import types
            self._client = genai.Client(
                api_key=self._key.strip(),
                http_options=types.HttpOptions(timeout=self._timeout * 1000),
            )
        return self._client

    def _call(self, system: str, user: str, json_mode: bool, max_output_tokens: int) -> str:
        from google.genai import types
        client = self._get_client()
        cfg = types.GenerateContentConfig(
            system_instruction=system,
            temperature=0.1,
            max_output_tokens=max_output_tokens,
            response_mime_type="application/json" if json_mode else "text/plain",
        )
        resp = client.models.generate_content(model=self.model, contents=user, config=cfg)
        text = (getattr(resp, "text", None) or "").strip()
        if not text:
            raise LLMError("llm_empty", "Gemini returned an empty response (possibly blocked).")
        return text

    async def generate(self, system, user, *, json_mode=True, max_output_tokens=4096) -> str:
        last: Exception | None = None
        for attempt in range(3):
            try:
                return await asyncio.to_thread(self._call, system, user, json_mode, max_output_tokens)
            except LLMError:
                raise
            except Exception as exc:  # SDK raises a variety of types
                last = exc
                msg = str(exc)
                transient = any(t in msg for t in ("429", "500", "503", "504", "UNAVAILABLE",
                                                    "RESOURCE_EXHAUSTED", "timed out", "Timeout"))
                log.warning("gemini call failed (attempt %d): %s", attempt + 1, msg[:200])
                if not transient or attempt == 2:
                    break
                await asyncio.sleep(1.5 * (attempt + 1))
        raise LLMError("llm_unavailable", f"Gemini request failed: {str(last)[:300]}")


_llm: LLM | None = None


def get_llm() -> LLM:
    global _llm
    if _llm is None:
        s = get_settings()
        if s.llm_provider == "mock":
            if s.is_production:
                raise RuntimeError("LLM_PROVIDER=mock is not allowed in production")
            from app.testing_llm import MockLLM
            _llm = MockLLM()
        else:
            _llm = GeminiLLM()
    return _llm


def set_llm(l: LLM | None) -> None:
    """Test hook."""
    global _llm
    _llm = l


def parse_json(text: str):
    t = text.strip()
    t = re.sub(r"^```(?:json)?\s*", "", t)
    t = re.sub(r"\s*```$", "", t)
    try:
        return json.loads(t)
    except json.JSONDecodeError:
        m = re.search(r"(\{.*\}|\[.*\])", t, re.S)
        if m:
            try:
                return json.loads(m.group(1))
            except json.JSONDecodeError:
                pass
    raise LLMError("llm_bad_json", "Model did not return valid JSON.")
