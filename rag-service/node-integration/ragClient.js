// Thin client the existing Node/Express app uses to talk to the Python RAG service.
// Requires: npm install axios form-data

const axios = require("axios");
const FormData = require("form-data");

const RAG_SERVICE_URL = process.env.RAG_SERVICE_URL || "http://localhost:8000";

async function ingestPdf({ studentId, title, fileBuffer, fileName }) {
  const form = new FormData();
  form.append("student_id", studentId);
  form.append("title", title);
  form.append("file", fileBuffer, fileName);

  const { data } = await axios.post(`${RAG_SERVICE_URL}/ingest/pdf`, form, {
    headers: form.getHeaders(),
    maxBodyLength: Infinity,
  });
  return data; // { document_id, status, chunk_count }
}

async function askQuestion({ studentId, question, documentId = null }) {
  const { data } = await axios.post(`${RAG_SERVICE_URL}/query`, {
    student_id: studentId,
    question,
    document_id: documentId,
  });
  return data; // { answer, citations }
}

async function summarizeDocument({ studentId, documentId }) {
  const { data } = await axios.post(`${RAG_SERVICE_URL}/summarize`, {
    student_id: studentId,
    document_id: documentId,
  });
  return data; // { summary }
}

module.exports = { ingestPdf, askQuestion, summarizeDocument };
