"""Token-aware chunking.

Windows are measured in tokens of the *embedding model's own tokenizer* so a chunk
never exceeds the model's max sequence length (silent truncation would make the tail
of the chunk unsearchable). Chunks never span pages, so page citations are exact.
"""
import re
from bisect import bisect_right
from dataclasses import dataclass
from typing import Protocol

_SENT_END = re.compile(r"[.!?]['\")\]]?\s")


class OffsetTokenizer(Protocol):
    def offsets(self, text: str) -> list[tuple[int, int]]: ...


class HFOffsetTokenizer:
    def __init__(self, hf_tokenizer):
        self.tok = hf_tokenizer

    def offsets(self, text: str) -> list[tuple[int, int]]:
        enc = self.tok(text, add_special_tokens=False, return_offsets_mapping=True,
                       truncation=False, verbose=False)
        return [tuple(o) for o in enc["offset_mapping"]]


class WhitespaceTokenizer:
    """Test double / emergency tokenizer: one token per whitespace-delimited word."""

    def offsets(self, text: str) -> list[tuple[int, int]]:
        return [(m.start(), m.end()) for m in re.finditer(r"\S+", text)]


@dataclass
class Chunk:
    index: int
    page_number: int
    text: str
    token_count: int


def chunk_page(text: str, tokenizer: OffsetTokenizer, size: int, overlap: int,
               start_index: int = 0, page_number: int = 1) -> list[Chunk]:
    if overlap >= size:
        raise ValueError("overlap must be < size")
    offs = tokenizer.offsets(text)
    n = len(offs)
    if n == 0:
        return []
    chunks: list[Chunk] = []
    starts = [o[0] for o in offs]
    i = 0
    idx = start_index
    while i < n:
        j = min(i + size, n)
        if j < n:
            # prefer to end on a sentence boundary within the last 25% of the window
            lo_char = offs[i + int(size * 0.75)][0] if i + int(size * 0.75) < n else offs[i][0]
            hi_char = offs[j - 1][1]
            best = None
            for m in _SENT_END.finditer(text, lo_char, hi_char + 1):
                best = m.start() + 1
            if best is not None:
                j2 = bisect_right(starts, best - 1)
                if j2 - i >= max(8, size // 2):
                    j = j2
        piece = text[offs[i][0]:offs[j - 1][1]].strip()
        if piece:
            chunks.append(Chunk(index=idx, page_number=page_number, text=piece, token_count=j - i))
            idx += 1
        if j >= n:
            break
        i = max(j - overlap, i + 1)
    return chunks
