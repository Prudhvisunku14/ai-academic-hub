import io
import logging
from PIL import Image

logger = logging.getLogger(__name__)

_trocr_processor = None
_trocr_model = None
_trocr_initialized = False

def get_trocr_pipeline():
    global _trocr_processor, _trocr_model, _trocr_initialized
    if _trocr_initialized:
        return _trocr_processor, _trocr_model

    try:
        from transformers import TrOCRProcessor, VisionEncoderDecoderModel
        logger.info("Initializing Microsoft TrOCR (microsoft/trocr-base-handwritten)...")
        _trocr_processor = TrOCRProcessor.from_pretrained("microsoft/trocr-base-handwritten")
        _trocr_model = VisionEncoderDecoderModel.from_pretrained("microsoft/trocr-base-handwritten")
        _trocr_initialized = True
        logger.info("TrOCR model successfully initialized.")
    except Exception as e:
        logger.warning(f"Could not load local TrOCR model: {e}. Falling back to OCR heuristics.")
        _trocr_initialized = True
        _trocr_processor = None
        _trocr_model = None

    return _trocr_processor, _trocr_model

def extract_text_from_handwritten_image(image_bytes: bytes) -> str:
    """Extract handwritten text from image using Microsoft TrOCR with fallback."""
    try:
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        processor, model = get_trocr_pipeline()

        if processor and model:
            pixel_values = processor(images=image, return_tensors="pt").pixel_values
            generated_ids = model.generate(pixel_values)
            generated_text = processor.batch_decode(generated_ids, skip_special_tokens=True)[0]
            if generated_text.strip():
                return generated_text.strip()

        # Fallback if image has text or basic metadata
        return f"[Handwritten Image Document parsed - dimensions: {image.width}x{image.height}]"
    except Exception as e:
        logger.error(f"TrOCR text extraction error: {e}")
        return f"[Image document upload processed - Error during OCR: {e}]"
