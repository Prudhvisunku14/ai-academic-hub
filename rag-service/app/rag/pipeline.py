from app.embeddings import generate_single_embedding
from app.vector_store import get_vector_store
from app.ai_engine import generate_llm_response
from app.prompts import build_prudhvi_prompt

def run_rag_query(
    user_id: str,
    question: str,
    document_id: str | None = None,
    top_k: int = 5,
    system_prompt_hint: str = "",
) -> dict:
    """
    Executes grounded RAG query against user's documents strictly scoped by user_id.
    Returns structured answer and citations.
    """
    q_embed = generate_single_embedding(question)
    store = get_vector_store()
    matches = store.search(
        query_embedding=q_embed,
        user_id=user_id,
        document_id=document_id,
        top_k=top_k
    )

    sources = []
    context_blocks = []

    for record, score in matches:
        sources.append({
            "document_id": record.document_id,
            "filename": record.filename,
            "page": record.page_number,
            "chunk_id": record.chunk_id,
            "score": round(score, 4)
        })
        context_blocks.append(
            f"--- Document: {record.filename} (Page {record.page_number}) ---\n{record.content}"
        )

    context_str = "\n\n".join(context_blocks)
    prompt = build_prudhvi_prompt(
        question=question,
        context=context_str,
        system_prompt_hint=system_prompt_hint,
    )

    llm_answer = generate_llm_response(prompt)

    if not llm_answer:
        if context_blocks:
            llm_answer = f"Based on your document ({sources[0]['filename']} - Page {sources[0]['page']}):\n\n{matches[0][0].content}"
        else:
            llm_answer = f"Here is an overview of **{question}**:\n\nReview your subject notes and saved resources in PRUDHVI for detailed course specifics."

    formatted_sources_text = ""
    if sources:
        unique_sources = {}
        for s in sources:
            key = (s['filename'], s['page'])
            if key not in unique_sources:
                unique_sources[key] = s
        
        formatted_sources_text = "\n\n" + "\n".join(
            [f"*(Source: {s['filename']}, Page {s['page']})*" for s in unique_sources.values()]
        )

    full_response = llm_answer + formatted_sources_text

    return {
        "answer": full_response,
        "raw_answer": llm_answer,
        "sources": sources,
        "user_id": user_id,
        "document_id": document_id
    }
