# ==============================
# IMPORTS
# ==============================
import fitz  # PyMuPDF
import requests
from bs4 import BeautifulSoup
from transformers import pipeline

# ==============================
# LOAD SUMMARIZATION MODEL
# ==============================
summarizer = pipeline("summarization", model="facebook/bart-large-cnn")

# ==============================
# PDF TEXT EXTRACTION
# ==============================
def extract_pdf_text(file_path):
    doc = fitz.open(file_path)
    text = ""
    for page in doc:
        text += page.get_text()
    return text

# ==============================
# URL TEXT EXTRACTION
# ==============================
def extract_url_text(url):
    response = requests.get(url)
    soup = BeautifulSoup(response.text, "html.parser")
    return soup.get_text()

# ==============================
# CLEAN TEXT
# ==============================
def clean_text(text):
    text = text.replace("\n", " ")
    return " ".join(text.split())

# ==============================
# CHUNK TEXT
# ==============================
def chunk_text(text, max_words=500):
    words = text.split()
    return [" ".join(words[i:i+max_words]) for i in range(0, len(words), max_words)]

# ==============================
# SUMMARIZATION
# ==============================
def summarize_text(text):
    chunks = chunk_text(text)
    summaries = []

    for chunk in chunks[:10]:  # limit for performance
        if len(chunk.strip()) > 50:
            result = summarizer(
                chunk,
                max_length=120,
                min_length=40,
                do_sample=False
            )
            summaries.append(result[0]['summary_text'])

    combined = " ".join(summaries)

    # Optional second-level summary
    if len(combined) > 200:
        combined = summarizer(
            combined,
            max_length=150,
            min_length=60,
            do_sample=False
        )[0]['summary_text']

    return combined

# ==============================
# MAIN PIPELINE
# ==============================
def run_pipeline(input_type, value):
    if input_type == "pdf":
        text = extract_pdf_text(value)
    elif input_type == "url":
        text = extract_url_text(value)
    else:
        return "Invalid input"

    text = clean_text(text)
    return summarize_text(text)

# ==============================
# EXAMPLE USAGE
# ==============================
if __name__ == "__main__":
    print(run_pipeline("pdf", "sample.pdf"))
    # print(run_pipeline("url", "https://example.com"))
