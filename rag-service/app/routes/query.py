from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.rag import run_rag_query
from app.summarizer import generate_academic_summary
from app.quiz_generator import generate_quiz_questions
from app.flashcards import generate_flashcards

router = APIRouter()

class QueryRequestModel(BaseModel):
    student_id: str
    question: str
    document_id: str | None = None
    system_prompt_hint: str = ""

class SummaryRequestModel(BaseModel):
    student_id: str
    document_id: str | None = None
    topic: str | None = ""

class QuizRequestModel(BaseModel):
    student_id: str
    document_id: str | None = None
    topic: str | None = ""
    count: int = 5
    difficulty: str = "Medium"

class FlashcardRequestModel(BaseModel):
    student_id: str
    document_id: str | None = None
    topic: str | None = ""
    count: int = 6

@router.post("/query")
async def query_endpoint(req: QueryRequestModel):
    try:
        res = run_rag_query(
            user_id=req.student_id,
            question=req.question,
            document_id=req.document_id,
            system_prompt_hint=req.system_prompt_hint,
        )
        return {
            "answer": res["answer"],
            "citations": [
                {
                    "document_id": s["document_id"],
                    "document_title": s["filename"],
                    "page_number": s["page"]
                }
                for s in res["sources"]
            ]
        }
    except Exception as e:
        raise HTTPException(500, f"Query execution failed: {e}") from e

@router.post("/summarize")
async def summarize_endpoint(req: SummaryRequestModel):
    try:
        res = generate_academic_summary(
            user_id=req.student_id,
            document_id=req.document_id,
            topic=req.topic or ""
        )
        return res
    except Exception as e:
        raise HTTPException(500, f"Summarization failed: {e}") from e

@router.post("/generate-quiz")
async def quiz_endpoint(req: QuizRequestModel):
    try:
        quizzes = generate_quiz_questions(
            user_id=req.student_id,
            document_id=req.document_id,
            topic=req.topic or "",
            count=req.count,
            difficulty=req.difficulty
        )
        return {"success": True, "quizzes": quizzes}
    except Exception as e:
        raise HTTPException(500, f"Quiz generation failed: {e}") from e

@router.post("/generate-flashcards")
async def flashcard_endpoint(req: FlashcardRequestModel):
    try:
        cards = generate_flashcards(
            user_id=req.student_id,
            document_id=req.document_id,
            topic=req.topic or "",
            count=req.count
        )
        return {"success": True, "flashcards": cards}
    except Exception as e:
        raise HTTPException(500, f"Flashcard generation failed: {e}") from e

