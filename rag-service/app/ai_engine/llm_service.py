import os
import logging
import google.generativeai as genai

logger = logging.getLogger(__name__)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

MODEL_FALLBACKS = [
    os.getenv("GEMINI_MODEL", "gemini-1.5-flash"),
    "gemini-2.0-flash",
    "gemini-2.5-flash",
    "gemini-1.5-pro",
    "gemini-flash-latest"
]

def generate_llm_response(prompt: str, system_instruction: str = "") -> str:
    """Generates AI response using Gemini with automatic model fallback."""
    if not GEMINI_API_KEY:
        logger.warning("GEMINI_API_KEY missing. Cannot invoke Gemini LLM.")
        return ""

    for model_name in MODEL_FALLBACKS:
        try:
            model = genai.GenerativeModel(
                model_name=model_name,
                system_instruction=system_instruction if system_instruction else None
            )
            response = model.generate_content(prompt)
            if response and response.text:
                return response.text.strip()
        except Exception as e:
            logger.warning(f"Model {model_name} invocation failed: {e}")

    return ""
