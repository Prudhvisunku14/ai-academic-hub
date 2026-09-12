from dataclasses import dataclass
from app.config import settings
from app.extraction import Page


@dataclass
class Chunk:
    content: str
    page_number: int  # page the chunk STARTS on


def chunk_pages(pages: list[Page]) -> list[Chunk]:
    """Concatenate page text, then split into overlapping chunks, remembering
    which page each chunk started on so we can cite it later."""
    # Build one long string with page-boundary markers so we can map offsets back to pages.
    full_text = ""
    offset_to_page: list[tuple[int, int]] = []  # (start_offset, page_number)

    for page in pages:
        if not page.text:
            continue
        offset_to_page.append((len(full_text), page.number))
        full_text += page.text + "\n\n"

    if not full_text.strip():
        return []

    chunks: list[Chunk] = []
    start = 0
    n = len(full_text)

    while start < n:
        end = min(start + settings.chunk_size, n)

        # try to break on a paragraph/sentence boundary near `end`
        if end < n:
            break_point = full_text.rfind("\n\n", start, end)
            if break_point == -1:
                break_point = full_text.rfind(". ", start, end)
            if break_point > start:
                end = break_point + 1

        content = full_text[start:end].strip()
        if content:
            page_number = _page_for_offset(offset_to_page, start)
            chunks.append(Chunk(content=content, page_number=page_number))

        if end >= n:
            break
        start = max(end - settings.chunk_overlap, start + 1)

    return chunks


def _page_for_offset(offset_to_page: list[tuple[int, int]], offset: int) -> int:
    page_number = offset_to_page[0][1]
    for start_offset, page in offset_to_page:
        if start_offset > offset:
            break
        page_number = page
    return page_number
