import fitz  # PyMuPDF

from app.textutil import clean_page_text, strip_repeated_lines


class ExtractionError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def extract_pdf_pages(pdf_bytes: bytes, max_pages: int = 400) -> tuple[list[tuple[int, str]], int]:
    """Return ([(page_number, cleaned_text)], total_pages) for pages that have real text.

    Scanned/image-only PDFs raise ExtractionError('no_text'). OCR is intentionally not
    performed and, crucially, no placeholder/OCR-error string is ever returned as text.
    """
    if not pdf_bytes.startswith(b"%PDF-"):
        raise ExtractionError("not_pdf", "File is not a valid PDF (missing %PDF header).")
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:  # corrupted file
        raise ExtractionError("corrupt_pdf", f"PDF could not be opened: {exc}") from exc
    try:
        if doc.needs_pass:
            raise ExtractionError("encrypted_pdf", "PDF is password protected.")
        if len(doc) > max_pages:
            raise ExtractionError("too_many_pages", f"PDF has {len(doc)} pages; the limit is {max_pages}.")
        raw = [(i + 1, doc[i].get_text("text")) for i in range(len(doc))]
        page_count = len(doc)
    finally:
        doc.close()

    cleaned = [clean_page_text(t) for _, t in raw]
    cleaned = strip_repeated_lines(cleaned)
    pages = [(num, t) for (num, _), t in zip(raw, cleaned) if len(t.strip()) >= 3]
    if sum(len(t) for _, t in pages) < 20:
        raise ExtractionError(
            "no_text",
            "This PDF has no extractable text (it looks scanned or image-only). OCR is not enabled.",
        )
    return pages, page_count
