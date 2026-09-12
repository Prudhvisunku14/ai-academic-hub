import numpy as np
import logging

logger = logging.getLogger(__name__)

class VectorRecord:
    def __init__(
        self,
        chunk_id: str,
        document_id: str,
        user_id: str,
        filename: str,
        subject: str,
        page_number: int,
        content: str,
        embedding: list[float]
    ):
        self.chunk_id = chunk_id
        self.document_id = document_id
        self.user_id = str(user_id)
        self.filename = filename
        self.subject = subject
        self.page_number = page_number
        self.content = content
        self.embedding = np.array(embedding, dtype=np.float32)

class VectorStore:
    def __init__(self):
        self.records: list[VectorRecord] = []

    def add_records(self, records: list[VectorRecord]):
        self.records.extend(records)
        logger.info(f"Added {len(records)} records to vector store. Total records: {len(self.records)}")

    def search(
        self,
        query_embedding: list[float],
        user_id: str,
        document_id: str | None = None,
        top_k: int = 5
    ) -> list[tuple[VectorRecord, float]]:
        """
        Performs vector similarity search strictly scoped by user_id.
        User A will NEVER see User B's documents.
        """
        target_user_id = str(user_id)
        filtered_records = [
            r for r in self.records if r.user_id == target_user_id
        ]

        if document_id:
            filtered_records = [
                r for r in filtered_records if r.document_id == document_id
            ]

        if not filtered_records:
            return []

        q_vec = np.array(query_embedding, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            return []
        q_vec = q_vec / q_norm

        results = []
        for r in filtered_records:
            r_norm = np.linalg.norm(r.embedding)
            if r_norm == 0:
                continue
            sim = float(np.dot(q_vec, r.embedding / r_norm))
            results.append((r, sim))

        results.sort(key=lambda x: x[1], reverse=True)
        return results[:top_k]

# Singleton instance for vector store
vector_store_instance = VectorStore()

def get_vector_store() -> VectorStore:
    return vector_store_instance
