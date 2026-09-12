import json
from app.ai_engine import generate_llm_response
from app.vector_store import get_vector_store

def generate_quiz_questions(
    user_id: str,
    document_id: str | None = None,
    topic: str = "",
    count: int = 5,
    difficulty: str = "Medium"
) -> list[dict]:
    """
    Generates academic multiple-choice quiz questions.
    Each item contains: question, options, correctAnswer (index 0-3), and explanation.
    """
    store = get_vector_store()
    target_user_id = str(user_id)
    records = [r for r in store.records if r.user_id == target_user_id]
    if document_id:
        records = [r for r in records if r.document_id == document_id]

    doc_context = "\n".join([r.content for r in records[:8]]) if records else ""

    prompt = f"""You are an Expert Academic Test Generator.
Generate exactly {count} multiple-choice questions (MCQs) for university students based on the subject/context below.

Topic: {topic or 'Academic Study Topic'}
Difficulty Level: {difficulty}
Context Material:
{doc_context[:6000]}

Return JSON array where each object has this EXACT schema:
[
  {{
    "question": "What is the primary function of...",
    "options": [
      "Option A statement",
      "Option B statement",
      "Option C statement",
      "Option D statement"
    ],
    "correctAnswer": 0,
    "explanation": "Detailed step-by-step academic explanation why Option A is correct."
  }}
]
Return ONLY valid JSON array with {count} questions."""

    raw_response = generate_llm_response(prompt)

    try:
        if "```json" in raw_response:
            raw_response = raw_response.split("```json")[1].split("```")[0].strip()
        elif "```" in raw_response:
            raw_response = raw_response.split("```")[1].split("```")[0].strip()
        quizzes = json.loads(raw_response)
        if isinstance(quizzes, list) and len(quizzes) > 0:
            return quizzes
    except Exception:
        pass

    # Fallback Quiz Generator
    fallback_list = []
    for i in range(1, count + 1):
        fallback_list.append({
            "question": f"Question {i}: What is a core principle of {topic or 'this subject'} at {difficulty} level?",
            "options": [
                f"Fundamental rule governing {topic or 'the material'}",
                f"Secondary condition applicable under specific constraints",
                f"Alternative theoretical hypothesis",
                f"None of the above"
            ],
            "correctAnswer": 0,
            "explanation": f"Option A represents the primary foundational law for {topic or 'this academic topic'}."
        })
    return fallback_list
