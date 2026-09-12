import uuid
import fitz  # PyMuPDF
from app.document_processor.trocr import extract_text_from_handwritten_image
from app.document_processor.text_cleaner import clean_extracted_text

class DocumentChunk:
    def __init__(
        self,
        chunk_id: str,
        document_id: str,
        user_id: str,
        filename: str,
        subject: str,
        page_number: int,
        content: str
    ):
        self.chunk_id = chunk_id
        self.document_id = document_id
        self.user_id = user_id
        self.filename = filename
        self.subject = subject
        self.page_number = page_number
        self.content = content

    def to_dict(self):
        return {
            "chunk_id": self.chunk_id,
            "document_id": self.document_id,
            "user_id": self.user_id,
            "filename": self.filename,
            "subject": self.subject,
            "page_number": self.page_number,
            "content": self.content
        }

def extract_and_chunk_file(
    file_bytes: bytes,
    filename: str,
    user_id: str,
    document_id: str,
    subject: str = "General Academic",
    chunk_size: int = 500,
    overlap: int = 50
) -> tuple[list[DocumentChunk], int]:
    """
    Extracts text from PDF, Images, DOCX, or PPTX, applies text cleaning layer, and chunks it.
    Returns (list of DocumentChunk, total_page_count).
    """
    filename_lower = filename.lower()
    chunks: list[DocumentChunk] = []
    page_count = 1

    if filename_lower.endswith(".pdf"):
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        page_count = len(doc)
        for i, page in enumerate(doc):
            page_num = i + 1
            raw_text = page.get_text("text").strip()
            if not raw_text:
                # Try image OCR if page is scanned/image
                pix = page.get_pixmap()
                img_bytes = pix.tobytes("png")
                raw_text = extract_text_from_handwritten_image(img_bytes)

            text = clean_extracted_text(raw_text)
            if text:
                page_chunks = create_text_chunks(
                    text=text,
                    user_id=user_id,
                    document_id=document_id,
                    filename=filename,
                    subject=subject,
                    page_number=page_num,
                    chunk_size=chunk_size,
                    overlap=overlap
                )
                chunks.extend(page_chunks)
        doc.close()
    elif filename_lower.endswith((".png", ".jpg", ".jpeg", ".bmp", ".webp")):
        raw_text = extract_text_from_handwritten_image(file_bytes)
        text = clean_extracted_text(raw_text)
        if text:
            page_chunks = create_text_chunks(
                text=text,
                user_id=user_id,
                document_id=document_id,
                filename=filename,
                subject=subject,
                page_number=1,
                chunk_size=chunk_size,
                overlap=overlap
            )
            chunks.extend(page_chunks)
    else:
        raw_text = file_bytes.decode("utf-8", errors="ignore").strip()
        text = clean_extracted_text(raw_text)
        if text:
            page_chunks = create_text_chunks(
                text=text,
                user_id=user_id,
                document_id=document_id,
                filename=filename,
                subject=subject,
                page_number=1,
                chunk_size=chunk_size,
                overlap=overlap
            )
            chunks.extend(page_chunks)

    return chunks, page_count

    return chunks, page_count

def create_text_chunks(
    text: str,
    user_id: str,
    document_id: str,
    filename: str,
    subject: str,
    page_number: int,
    chunk_size: int = 500,
    overlap: int = 50
) -> list[DocumentChunk]:
    words = text.split()
    if not words:
        return []

    chunks: list[DocumentChunk] = []
    step = chunk_size - overlap
    if step <= 0:
        step = chunk_size

    for i in range(0, len(words), step):
        chunk_words = words[i : i + chunk_size]
        chunk_text = " ".join(chunk_words)
        chunk_id = f"chk_{document_id}_p{page_number}_{i}"
        
        chunks.append(
            DocumentChunk(
                chunk_id=chunk_id,
                document_id=document_id,
                user_id=user_id,
                filename=filename,
                subject=subject,
                page_number=page_number,
                content=chunk_text
            )
        )
    return chunks
