import re

def clean_extracted_text(text: str) -> str:
    """
    Cleans extracted document text before chunking, embedding, and vector database storage.
    Strips LaTeX artifacts, markdown symbols, HTML/SVG tags, PDF headers/footers/noise, and formatting glitches.
    """
    if not text or not isinstance(text, str):
        return ""

    # A) Remove HTML / SVG / XML tags
    text = re.sub(r'<[^>]+>', ' ', text)

    # B) Remove & convert LaTeX artifacts
    # \text{SQL / Statistics} -> SQL / Statistics
    text = re.sub(r'\\text\s*\{([^}]*)\}', r'\1', text)
    # \begin{...} and \end{...}
    text = re.sub(r'\\(begin|end)\s*\{[^}]*\}', ' ', text)
    # Convert arrows \longrightarrow, \rightarrow -> →
    text = re.sub(r'\\(longrightarrow|rightarrow|to)', ' → ', text)
    text = re.sub(r'\\(leftarrow|left-]+)', ' ← ', text)
    # \frac{a}{b} -> (a / b)
    text = re.sub(r'\\frac\s*\{([^}]*)\}\s*\{([^}]*)\}', r'(\1 / \2)', text)
    # Remove LaTeX math delimiters \(, \), \[, \], $$, $
    text = re.sub(r'\\\(|\\\)|\\\[|\\\]|\$\$|\$', ' ', text)
    # Remove residual LaTeX commands e.g. \lambda, \alpha
    text = re.sub(r'\\[a-zA-Z]+', ' ', text)

    # C) Remove PDF Noise: URLs, copyright, license info, headers/footers, page markers
    text = re.sub(r'https?://\S+|www\.\S+', '', text)
    text = re.sub(r'(?i)(copyright|all rights reserved|licensed under|creative commons|page \d+ of \d+|\bpage \d+\b)', ' ', text)

    # D) Strip Markdown artifacts (** , *** , ### , ---)
    text = re.sub(r'[\*\#\_]{2,}', ' ', text)
    text = re.sub(r'^[#\-=\*]{2,}\s*$', ' ', text, flags=re.MULTILINE)

    # E) Fix formatting: collapse spaces, normalize line breaks, remove control characters
    text = re.sub(r'[\r\n]+', '\n', text)
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]', '', text)

    return text.strip()
