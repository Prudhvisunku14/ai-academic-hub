"""
Smart Summarizer Pipeline
─────────────────────────
Offline, local PDF/URL summarizer using PyMuPDF, BeautifulSoup, and Hugging Face's BART model.

Implements document type detection (Resume, Notes, Article) and structures summaries accordingly.
"""

import os
import re
import sys
import requests
from bs4 import BeautifulSoup

# Redirect Hugging Face cache to D drive to avoid low disk space issues on C drive
os.environ["HF_HOME"] = r"d:\DOWNLOAND_NEW_D\.hf_cache"
os.environ["HF_HUB_DISABLE_DISK_SPACE_WARNING"] = "1"

# ==============================
# 1. INPUT HANDLING & EXTRACTION
# ==============================

def extract_pdf_text(file_path):
    """Extract all text from a PDF file using PyMuPDF (fitz)."""
    import fitz  # PyMuPDF
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"PDF file not found at: {file_path}")
    
    doc = fitz.open(file_path)
    text = ""
    for page in doc:
        page_text = page.get_text()
        if page_text:
            text += page_text + "\n"
    doc.close()
    return text

def extract_url_text(url):
    """Fetch URL and extract main visible body text using BeautifulSoup."""
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/120.0.0.0 Safari/537.36"
        )
    }
    response = requests.get(url, headers=headers, timeout=15)
    response.raise_for_status()

    soup = BeautifulSoup(response.text, "html.parser")

    # Remove irrelevant script, style, nav, and structural markup tags
    for element in soup(["script", "style", "nav", "footer", "header", "aside", "form", "svg", "noscript"]):
        element.decompose()

    # Get readable text
    return soup.get_text(separator=" ")

# ==============================
# 2. VALIDATION
# ==============================

def validate_extracted_text(text):
    """Verify first 500 chars of text and ensure it contains meaningful content."""
    if not text or not text.strip():
        raise ValueError("Extraction Error: Extracted text is completely empty.")

    # Cleaned sample for printing/checking
    sample = text.strip()[:500]
    print(f"\n[DEBUG] Extracted Text Sample (First 500 chars):\n{'-'*50}\n{sample}\n{'-'*50}")

    # Check for placeholder/junk files (e.g. files with only metadata or tiny words)
    words = [w.lower() for w in re.findall(r'\b[a-zA-Z]{2,}\b', text)]
    
    if len(words) < 15:
        raise ValueError("Validation Error: Extracted content is too short to be a valid document.")

    # Stopwords/meaningful words density check
    meaningful_keywords = {
        "the", "and", "of", "to", "in", "is", "for", "with", "on", "at", "by", 
        "education", "skills", "experience", "projects", "resume", "summary", 
        "abstract", "introduction", "conclusions", "references", "http", "www"
    }
    has_meaningful_word = any(w in meaningful_keywords for w in words)
    
    # Specific ban list for spam/search keywords
    banned_keywords = {"ai_res", "gnoopj", "test"}
    words_set = set(words)
    only_junk = len(words_set - banned_keywords) == 0

    if not has_meaningful_word or only_junk:
        raise ValueError("Validation Error: Extracted text appears to be garbage or keyword placeholders.")

    return True

# ==============================
# 3. TEXT CLEANING
# ==============================

def clean_text(text):
    """Normalize whitespace, remove carriage returns and normalize sentences."""
    # Replace multiple newlines or tabs with a single space
    text = re.sub(r'\s+', ' ', text)
    # Remove control characters
    text = re.sub(r'[\x00-\x1f\x7f-\x9f]', '', text)
    # Remove extra spaces around punctuation
    text = re.sub(r'\s+([.,;:?!])', r'\1', text)
    return text.strip()

# ==============================
# 4. CONTENT DETECTION
# ==============================

def detect_document_type(text):
    """Detect if document is a Resume, Notes, or a standard Article."""
    text_lower = text.lower()
    
    # Heuristics for Resume
    resume_signals = ["education", "experience", "skills", "projects", "employment", "achievements", "work history", "curriculum vitae", "cv", "resume"]
    resume_score = sum(1 for word in resume_signals if word in text_lower)
    
    # Heuristics for Notes
    notes_signals = ["lecture", "chapter", "definition", "notes", "summary", "topic", "formula", "outline", "syllabus", "bullet", "study guide"]
    notes_score = sum(1 for word in notes_signals if word in text_lower)

    if resume_score >= 3:
        return "resume"
    elif notes_score >= 3:
        return "notes"
    else:
        return "article"

# ==============================
# 5. CHUNKING
# ==============================

def chunk_text(text, doc_type, max_words=500):
    """Split text into chunks of 400-500 words ONLY if long. Resume is NOT chunked."""
    words = text.split()
    word_count = len(words)

    # Logging
    print(f"[DEBUG] Document Type: {doc_type.upper()}")
    print(f"[DEBUG] Total Word Count: {word_count}")

    if doc_type == "resume" or word_count <= 600:
        print("[DEBUG] Text is short or a resume. Skipping chunking.")
        return [text]

    chunks = []
    for i in range(0, word_count, max_words):
        chunk = " ".join(words[i : i + max_words])
        chunks.append(chunk)
        
    print(f"[DEBUG] Split text into {len(chunks)} chunks.")
    for idx, c in enumerate(chunks):
        print(f"  - Chunk {idx + 1} size: {len(c.split())} words")
        
    return chunks

# ==============================
# 6. SUMMARIZATION PIPELINE (LOCAL)
# ==============================

_summarizer_pipeline = None

def get_summarizer():
    """Lazy load the transformers pipeline locally."""
    global _summarizer_pipeline
    if _summarizer_pipeline is None:
        from transformers import pipeline
        print("\n[*] Loading local facebook/bart-large-cnn model (downloads ~1.6 GB if not cached)...")
        _summarizer_pipeline = pipeline("summarization", model="facebook/bart-large-cnn", device=-1)
        print("[*] Local model loaded successfully.\n")
    return _summarizer_pipeline

def generate_summary(text_chunks, doc_type):
    """Generate BART summaries for each chunk and optionally re-summarize."""
    summarizer = get_summarizer()
    chunk_summaries = []

    for idx, chunk in enumerate(text_chunks):
        word_count = len(chunk.split())
        # Safe bounds for max/min lengths based on chunk word count
        max_len = min(120, max(40, word_count // 2))
        min_len = min(40, max_len - 10)

        result = summarizer(chunk, max_length=max_len, min_length=min_len, do_sample=False)
        chunk_summaries.append(result[0]['summary_text'])

    combined = " ".join(chunk_summaries)

    # Optional re-summarization pass if combined output is long
    if len(text_chunks) > 1 and len(combined.split()) > 200:
        print("[DEBUG] Combined summary is long. Performing a second-level summary pass...")
        result = summarizer(combined, max_length=150, min_length=60, do_sample=False)
        combined = result[0]['summary_text']

    return combined

# ==============================
# 7. FORMATTED STRUCTURING
# ==============================

def structure_output(text, summary, doc_type):
    """Parse text and summary to structure the final outputs per document type."""
    sentences = [s.strip() for s in re.split(r'(?<=[.!?]) +', summary) if s.strip()]
    
    # 1. Main summary sentence
    final_summary = sentences[0] if sentences else "No summary generated."

    # 2. Extract key points (bullet-points)
    key_points = []
    if doc_type == "resume":
        # Heuristically pull out education, skills, and projects
        edu_match = re.search(r'(education|university|college|btech|degree)[\s\S]{1,150}', text, re.IGNORECASE)
        skills_match = re.search(r'(skills|languages|technologies|tools)[\s\S]{1,150}', text, re.IGNORECASE)
        proj_match = re.search(r'(projects|experience|employment|work)[\s\S]{1,200}', text, re.IGNORECASE)

        if edu_match:
            edu_text = re.sub(r'\s+', ' ', edu_match.group(0)).strip()
            key_points.append(f"Education: {edu_text[:90]}...")
        if skills_match:
            skills_text = re.sub(r'\s+', ' ', skills_match.group(0)).strip()
            key_points.append(f"Skills: {skills_text[:90]}...")
        if proj_match:
            proj_text = re.sub(r'\s+', ' ', proj_match.group(0)).strip()
            key_points.append(f"Key Work/Project: {proj_text[:90]}...")
            
        # Fallback if parsing failed
        if not key_points:
            key_points = [s for s in sentences[1:4]]
    else:
        # Default bullet points from summary sentences
        key_points = [s for s in sentences[1:5]]
        
    # Standardize Key Points layout
    if not key_points:
        key_points = ["No key highlights detected."]
    key_points_formatted = "\n".join(f"• {point}" for point in key_points)

    # 3. Detailed Summary Explanation
    detailed_summary = summary

    # Print output in target structure
    output = f"""📘 Summary:
{final_summary}

🧠 Key Points:
{key_points_formatted}

📌 Detailed Summary:
{detailed_summary}"""
    
    return output

# ==============================
# 8. MAIN ENTRY PIPELINE
# ==============================

def run_pipeline(input_type, value):
    """Execute full extraction, validation, cleaning, chunking, and summarization pipeline."""
    try:
        # Step 1: Text Extraction
        if input_type == "pdf":
            raw_text = extract_pdf_text(value)
        elif input_type == "url":
            raw_text = extract_url_text(value)
        else:
            return "Error: Invalid input type. Use 'pdf' or 'url'."

        # Step 2: Validation
        validate_extracted_text(raw_text)

        # Step 3: Text Cleaning
        text = clean_text(raw_text)

        # Step 4: Content Type Detection
        doc_type = detect_document_type(text)

        # Step 5: Chunking
        chunks = chunk_text(text, doc_type)

        # Step 6: Summarize
        raw_summary = generate_summary(chunks, doc_type)

        # Step 7: Structure and Return Output
        return structure_output(text, raw_summary, doc_type)

    except Exception as e:
        return f"Pipeline Error: {str(e)}"

# ==============================
# EXAMPLE USAGE
# ==============================
if __name__ == "__main__":
    if len(sys.argv) == 3:
        input_type = sys.argv[1].lower()
        value = sys.argv[2]
        print(run_pipeline(input_type, value))
    else:
        print("Usage: python summarizer.py [pdf/url] [file_path/link]")
        print("\nRunning default test on sample.pdf...")
        # Create a mock pdf if missing for demonstration
        if not os.path.exists("sample.pdf"):
            # pyrefly: ignore [missing-import]
            import fitz
            doc = fitz.open()
            page = doc.new_page()
            page.insert_text((50, 50), "John Doe Resume\nEducation: B.Tech Computer Science from IIT Delhi.\nSkills: Python, Machine Learning, PyTorch, React, Java.\nExperience: Software Developer Intern at Google, worked on search optimization. Built an offline summarizer app with BART.")
            doc.save("sample.pdf")
            doc.close()
        print(run_pipeline("pdf", "sample.pdf"))
