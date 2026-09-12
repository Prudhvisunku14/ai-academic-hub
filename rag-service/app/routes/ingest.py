import uuid
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from app.mongo import get_db
from app.storage import upload_pdf
from app.document_processor import extract_and_chunk_file
from app.embeddings import generate_embeddings
from app.vector_store import get_vector_store, VectorRecord
from app.models import IngestResponse

router = APIRouter()


@router.post("/ingest/pdf", response_model=IngestResponse)
async def ingest_pdf(
    student_id: str = Form(...),
    title: str = Form(...),
    subject: str = Form("General Academic"),
    file: UploadFile = File(...),
):
    try:
        pdf_bytes = await file.read()
        document_id = str(uuid.uuid4())
        
        chunks, page_count = extract_and_chunk_file(
            file_bytes=pdf_bytes,
            filename=file.filename or title,
            user_id=student_id,
            document_id=document_id,
            subject=subject
        )
    except Exception as e:
        raise HTTPException(500, f"Failed to extract document text: {e}") from e

    if not chunks:
        raise HTTPException(422, "This PDF has little to no extractable text — it may be scanned or handwritten. OCR support isn't wired in yet.")

    try:
        vectors = generate_embeddings([c.content for c in chunks])
    except Exception as e:
        raise HTTPException(500, f"Failed to build embeddings: {e}") from e

    # Store in FAISS / User-isolated Vector Store
    v_store = get_vector_store()
    records = [
        VectorRecord(
            chunk_id=c.chunk_id,
            document_id=c.document_id,
            user_id=c.user_id,
            filename=c.filename,
            subject=c.subject,
            page_number=c.page_number,
            content=c.content,
            embedding=v
        )
        for c, v in zip(chunks, vectors)
    ]
    v_store.add_records(records)

    storage_path = f"{student_id}/{document_id}.pdf"
    try:
        upload_pdf(storage_path, pdf_bytes)
    except Exception:
        pass

    db = get_db()

    try:
        await db.documents.insert_one({
            "_id": document_id,
            "student_id": student_id,
            "source_type": "pdf",
            "title": title,
            "filename": file.filename or title,
            "subject": subject,
            "storage_path": storage_path,
            "status": "ready",
            "page_count": page_count,
        })
    except Exception as e:
        # Ignore DB insertion error if mongo is offline (FAISS in-memory is ready)
        pass

    if chunks:
        try:
            await db.chunks.insert_many([
                {
                    "chunk_id": c.chunk_id,
                    "document_id": document_id,
                    "student_id": student_id,
                    "filename": c.filename,
                    "subject": c.subject,
                    "source_type": "pdf",
                    "page_number": c.page_number,
                    "content": c.content,
                    "embedding": vector,
                }
                for c, vector in zip(chunks, vectors)
            ])
        except Exception:
            pass

    return IngestResponse(document_id=document_id, status="ready", chunk_count=len(chunks))

