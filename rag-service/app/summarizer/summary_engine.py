from app.ai_engine import generate_llm_response
from app.vector_store import get_vector_store

def generate_academic_summary(user_id: str, document_id: str | None = None, topic: str = "") -> dict:
    """
    Generates a 3-part academic summary:
    1. Short summary
    2. Detailed notes
    3. Important exam points
    """
    store = get_vector_store()

    target_user_id = str(user_id)
    records = [r for r in store.records if r.user_id == target_user_id]
    if document_id:
        records = [r for r in records if r.document_id == document_id]

    doc_context = "\n".join([r.content for r in records[:10]]) if records else ""

    prompt = f"""You are a top-tier Academic Summarizer for university students.
Generate a structured 3-part summary based on the provided material/topic.

Topic/Resource: {topic or 'Academic Study Material'}

Context Content:
{doc_context[:8000]}

Generate exact JSON matching this format:
{{
  "short_summary": "A concise 2-3 sentence executive overview...",
  "detailed_notes": [
    "Comprehensive note point 1 with full explanations",
    "Comprehensive note point 2 with key formulas/principles",
    "Comprehensive note point 3"
  ],
  "important_exam_points": [
    "High-yield exam question concept 1",
    "High-yield exam question concept 2",
    "Key definition or theorem to memorize"
  ]
}}
Return ONLY valid JSON."""

    raw_response = generate_llm_response(prompt)

    import json
    try:
        if "```json" in raw_response:
            raw_response = raw_response.split("```json")[1].split("```")[0].strip()
        elif "```" in raw_response:
            raw_response = raw_response.split("```")[1].split("```")[0].strip()
        parsed = json.loads(raw_response)
        return parsed
    except Exception:
        # Fallback structured response
        return {
            "short_summary": f"Executive summary for {topic or 'Study Material'}: Key concepts covering core principles and academic fundamentals.",
            "detailed_notes": [
                f"Core Concept 1: Primary principles of {topic or 'the subject'}.",
                "Core Concept 2: Methodological steps and problem-solving techniques.",
                "Core Concept 3: Applied examples and practical case studies."
            ],
            "important_exam_points": [
                f"Exam Highlight 1: Define key terminology in {topic or 'the document'}.",
                "Exam Highlight 2: Compare and contrast theoretical models.",
                "Exam Highlight 3: Standard numerical/algorithmic solution steps."
            ]
        }
