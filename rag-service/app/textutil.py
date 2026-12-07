"""Conservative text cleaning and quote normalisation.

Cleaning deliberately does NOT strip numbers, '$', URLs, 'page N' or markup:
those can be real facts in an academic document.
"""
import re
import unicodedata
from collections import Counter

_CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def clean_page_text(text: str) -> str:
    if not text:
        return ""
    text = unicodedata.normalize("NFKC", text)
    text = _CTRL.sub("", text)
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)          # de-hyphenate line-break words
    text = re.sub(r"[ \t ]+", " ", text)
    text = re.sub(r"\n[ ]+", "\n", text)
    text = re.sub(r"(?<!\n)\n(?!\n)", " ", text)           # single newline -> space
    text = re.sub(r"\n{2,}", "\n\n", text)
    return text.strip()


def strip_repeated_lines(pages: list[str]) -> list[str]:
    """Remove short lines (running headers/footers) that appear on most pages."""
    if len(pages) < 4:
        return pages
    counts: Counter[str] = Counter()
    for p in pages:
        for line in {ln.strip() for ln in p.split("\n") if ln.strip()}:
            if len(line) <= 80:
                counts[line] += 1
    threshold = max(3, int(len(pages) * 0.6))
    repeated = {ln for ln, c in counts.items() if c >= threshold}
    if not repeated:
        return pages
    return ["\n".join(ln for ln in p.split("\n") if ln.strip() not in repeated) for p in pages]


def norm_for_match(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).lower()
    text = re.sub(r"[\s ]+", " ", text)
    text = re.sub(r"[“”\"'`’‘]", "", text)
    return text.strip()


def quote_in_text(quote: str, text: str, min_len: int = 8) -> bool:
    q = norm_for_match(quote).strip(" .…")
    return len(q) >= min_len and q in norm_for_match(text)
