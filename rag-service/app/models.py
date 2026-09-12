from pydantic import BaseModel


class IngestResponse(BaseModel):
    document_id: str
    status: str
    chunk_count: int


class QueryRequest(BaseModel):
    student_id: str
    question: str
    document_id: str | None = None  # if set, restrict retrieval to this one doc


class Citation(BaseModel):
    document_id: str
    document_title: str
    page_number: int | None


class QueryResponse(BaseModel):
    answer: str
    citations: list[Citation]


class SummarizeRequest(BaseModel):
    student_id: str
    document_id: str


class SummarizeResponse(BaseModel):
    summary: str
