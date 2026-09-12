import json
from app.ai_engine import generate_llm_response
from app.vector_store import get_vector_store

def generate_flashcards(
    user_id: str,
    document_id: str | None = None,
    topic: str = "",
    count: int = 6
) -> list[dict]:
    """
    Generates Q&A study flashcards.
    Each item contains: question, answer, and category.
    """
    store = get_vector_store()
    target_user_id = str(user_id)
    records = [r for r in store.records if r.user_id == target_user_id]
    if document_id:
        records = [r for r in records if r.document_id == document_id]

    doc_context = "\n".join([r.content for r in records[:8]]) if records else ""

    prompt = f"""You are an Expert Study Card & Flashcard Creator.
Generate exactly {count} high-yield revision flashcards for university students.

Topic/Context: {topic or 'Academic Study Material'}
Context Material:
{doc_context[:6000]}

Return JSON array where each object has this EXACT schema:
[
  {{
    "question": "What is overfitting?",
    "answer": "A model performing exceptionally well on training data but poorly on unseen test data due to learning noise.",
    "category": "Key Definitions"
  }}
]
Return ONLY valid JSON array."""

    raw_response = generate_llm_response(prompt)

    try:
        if "```json" in raw_response:
            raw_response = raw_response.split("```json")[1].split("```")[0].strip()
        elif "```" in raw_response:
            raw_response = raw_response.split("```")[1].split("```")[0].strip()
        cards = json.loads(raw_response)
        if isinstance(cards, list) and len(cards) > 0:
            return cards
    except Exception:
        pass

    # Fallback Flashcards
    return [
        {
            "question": f"What is the main definition of {topic or 'this key concept'}?",
            "answer": f"The core definition and foundational principle governing {topic or 'the subject'}.",
            "category": "Definitions"
        },
        {
            "question": f"What are the key components of {topic or 'the system'}?",
            "answer": "Input processing, algorithmic computation, state transformation, and output generation.",
            "category": "Components"
        },
        {
            "question": f"How do you test or evaluate {topic or 'this model'}?",
            "answer": "Using standardized metrics, cross-validation datasets, and empirical performance benchmarks.",
            "category": "Evaluation"
        }
    ]
