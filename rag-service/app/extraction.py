import fitz  # PyMuPDF


class Page:
    def __init__(self, number: int, text: str):
        self.number = number
        self.text = text


def extract_pages(pdf_bytes: bytes) -> list[Page]:
    """Extract text page by page. Raises if the PDF looks scanned (no extractable text)."""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages: list[Page] = []
    total_chars = 0

    for i, page in enumerate(doc):
        text = page.get_text("text").strip()
        total_chars += len(text)
        pages.append(Page(number=i + 1, text=text))

    doc.close()

    # Heuristic: a real digital PDF averages well over ~20 chars/page even if sparse.
    # Near-zero total text almost always means a scanned/handwritten PDF slipped through.
    if total_chars < 20 * max(len(pages), 1):
        raise ValueError(
            "This PDF has little to no extractable text — it may be scanned or "
            "handwritten. OCR support isn't wired in yet."
        )

    return pages
