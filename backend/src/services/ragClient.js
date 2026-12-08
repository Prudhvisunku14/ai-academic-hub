/**
 * Thin, honest client for the Python RAG service.
 * There is NO local fallback: if the RAG service fails the caller gets a real error that the
 * UI shows, never a fabricated answer.
 */
import axios from 'axios';
import FormData from 'form-data';
import { env } from '../config/env.js';

const http = axios.create({ baseURL: env.ragServiceUrl, maxBodyLength: Infinity });

const PASS_THROUGH = new Set([400, 404, 409, 413, 422, 502, 503]);

const toError = (error) => {
  const err = new Error();
  if (error.response) {
    const status = error.response.status;
    const d = error.response.data?.detail;
    // 401/403 from the RAG service means OUR internal token is wrong: a server fault, not the user's.
    err.statusCode = PASS_THROUGH.has(status) ? status : 502;
    err.code = status === 401 ? 'rag_misconfigured' : (d && d.code) || 'rag_error';
    err.message = status === 401
      ? "The document AI service rejected this server's credentials."
      : (d && d.message) || (typeof d === 'string' ? d : `Document AI service error (${status})`);
  } else {
    err.statusCode = 503;
    err.code = 'rag_unavailable';
    err.message = 'The document AI service is unavailable right now. Please try again shortly.';
  }
  return err;
};

const call = async (method, url, userId, data, timeout) => {
  try {
    const res = await http.request({
      method,
      url,
      data,
      timeout,
      headers: {
        'X-Internal-Token': env.internalApiToken,
        'X-User-Id': String(userId),
        ...(data instanceof FormData ? data.getHeaders() : {}),
      },
    });
    return res.data;
  } catch (error) {
    throw toError(error);
  }
};

export const ingestPdf = ({ userId, documentId, title, fileBuffer, fileName }) => {
  const form = new FormData();
  form.append('title', title || fileName || 'Untitled');
  form.append('document_id', String(documentId));
  form.append('file', fileBuffer, { filename: fileName || 'document.pdf', contentType: 'application/pdf' });
  return call('post', '/ingest/pdf', userId, form, env.ragIngestTimeoutMs);
};

export const askQuestion = ({ userId, question, documentId = null, mode = 'grounded', systemPromptHint = '' }) =>
  call('post', '/query', userId, {
    question,
    document_id: documentId,
    mode,
    system_prompt_hint: String(systemPromptHint || '').slice(0, 400),
  }, 90000);

export const summarizeDocument = ({ userId, documentId }) =>
  call('post', '/summarize', userId, { document_id: documentId }, 180000);

export const generateQuiz = ({ userId, documentId, topic = '', count = 5, difficulty = 'Medium' }) =>
  call('post', '/generate-quiz', userId, { document_id: documentId, topic, count, difficulty }, 120000);

export const generateFlashcards = ({ userId, documentId, topic = '', count = 6 }) =>
  call('post', '/generate-flashcards', userId, { document_id: documentId, topic, count }, 120000);

export const deleteDocument = (userId, documentId) =>
  call('delete', `/documents/${encodeURIComponent(documentId)}`, userId, undefined, 30000);

export const listDocuments = (userId) => call('get', '/documents', userId, undefined, 30000);

export const ragReady = async () => {
  try {
    const { data } = await http.get('/ready', { timeout: 8000, validateStatus: () => true });
    return { ok: data?.status === 'ready', detail: data };
  } catch (err) {
    return { ok: false, error: err.code || err.message };
  }
};
