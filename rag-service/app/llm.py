from functools import lru_cache
import logging

import google.generativeai as genai
from google.api_core.exceptions import GoogleAPIError, RetryError, ResourceExhausted, NotFound, Unauthenticated
from app.config import settings

logger = logging.getLogger(__name__)


def _validate_gemini_api_key(api_key: str) -> None:
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing.")

    cleaned_key = api_key.strip()

    if cleaned_key.startswith(("ya29.", "Bearer ", "eyJ")):
        raise ValueError(
            "GEMINI_API_KEY looks like an OAuth access token or JWT, not a Gemini API key. "
            "Use a Gemini API key from Google AI Studio."
        )


_genai_initialized = False

try:
    if settings.gemini_api_key:
        _validate_gemini_api_key(settings.gemini_api_key)
        genai.configure(api_key=settings.gemini_api_key.strip())
        _genai_initialized = True
except Exception as exc:
    logger.warning(f"Gemini API initialization warning: {exc}")

# Build list of candidate models in priority order
configured_model = settings.gemini_model.strip() if settings.gemini_model else "gemini-flash-latest"
CANDIDATE_MODELS = []
for m in [configured_model, "gemini-flash-latest", "gemini-3.6-flash", "gemini-1.5-flash-latest", "gemini-2.0-flash"]:
    if m and m not in CANDIDATE_MODELS:
        CANDIDATE_MODELS.append(m)


@lru_cache(maxsize=16)
def _get_model(model_name: str, system_prompt: str):
    return genai.GenerativeModel(model_name=model_name, system_instruction=system_prompt)


def generate(system_prompt: str, user_prompt: str) -> str:
    if not _genai_initialized:
        raise RuntimeError("Gemini API key is not valid or not configured.")

    last_exception = None

    for model_name in CANDIDATE_MODELS:
        try:
            model = _get_model(model_name, system_prompt)
            response = model.generate_content(user_prompt, generation_config={"temperature": 0.2})
            text = getattr(response, "text", "") or ""
            if text:
                return text.strip()
        except (ResourceExhausted, NotFound) as err:
            logger.warning(f"Gemini model {model_name} failed ({type(err).__name__}). Trying fallback model...")
            last_exception = err
            continue
        except (GoogleAPIError, RetryError, Unauthenticated, Exception) as err:
            logger.warning(f"Gemini model {model_name} error: {err}. Attempting next candidate model...")
            last_exception = err
            continue

    raise RuntimeError(
        f"Gemini request failed across all candidate models ({CANDIDATE_MODELS}). "
        f"Last error: {last_exception}"
    ) from last_exception

