const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:9050/api').replace(/\/+$/, '');

const TOKEN_KEY = 'academic_hub_token';
export const authToken = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Wipe everything user-specific from this browser (shared-device safety). */
export const clearLocalUserData = () => {
  authToken.clear();
  ['academic_hub_profile', 'academic_hub_onboarding_draft', 'academic_hub_anonymous_id'].forEach((k) => localStorage.removeItem(k));
};

const UNAUTH_EVENT = 'academic-hub:unauthorized';

class ApiError extends Error {
  constructor(message, status, code, body) {
    super(message);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

const handleResponse = async (response) => {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError('Server returned an invalid response', response.status);
  }
  if (!response.ok) {
    throw new ApiError(data.message || `Request failed with status ${response.status}`, response.status, data.code, data);
  }
  return data;
};

const apiRequest = async (path, options = {}) => {
  const headers = { ...(options.headers || {}) };
  const token = authToken.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'network');
  }
  try {
    return await handleResponse(response);
  } catch (err) {
    if (err.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
      window.dispatchEvent(new Event(UNAUTH_EVENT));
    }
    throw err;
  }
};
export const onUnauthorized = (fn) => {
  window.addEventListener(UNAUTH_EVENT, fn);
  return () => window.removeEventListener(UNAUTH_EVENT, fn);
};

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });

export const authApi = {
  register: (payload) => apiRequest('/auth/register', json('POST', payload)),
  login: (payload) => apiRequest('/auth/login', json('POST', payload)),
  me: () => apiRequest('/auth/me'),
};

export const uploadApi = {
  /** Private file upload for resources (multipart; PDFs are indexed for AI features). */
  uploadFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiRequest('/upload', { method: 'POST', body: fd });
  },
  /** Assistant upload: the PDF must be indexed or the request fails. */
  uploadRagPdf: (file, title) => {
    const fd = new FormData();
    fd.append('file', file);
    if (title) fd.append('title', title);
    return apiRequest('/rag/upload', { method: 'POST', body: fd });
  },
};

export const fileApi = {
  /** Files are private: fetch with the auth header and hand the browser a blob URL. */
  blobUrl: async (fileId) => {
    const res = await fetch(`${API_BASE_URL}/files/${fileId}/content`, { headers: { Authorization: `Bearer ${authToken.get()}` } });
    if (!res.ok) throw new ApiError('Could not load the file', res.status);
    return URL.createObjectURL(await res.blob());
  },
};

export const aiApi = {
  searchResources: (query) => apiRequest('/ai/search-resources', json('POST', { query })),
  /** mode: 'grounded' (documents only) | 'general' (explicitly ungrounded, labelled by the server) */
  queryRag: (question, documentId = null, systemPromptHint = '', mode = 'grounded') =>
    apiRequest('/rag/query', json('POST', { question, documentId, systemPromptHint, mode })),
  summarizeRag: (documentId) => apiRequest('/rag/summarize', json('POST', { documentId })),
  generateQuizRag: (topic = '', count = 5, difficulty = 'Medium', documentId) =>
    apiRequest('/rag/quiz', json('POST', { topic, count, difficulty, documentId })),
  generateFlashcardsRag: (topic = '', count = 6, documentId) =>
    apiRequest('/rag/flashcards', json('POST', { topic, count, documentId })),
};

export const resourceApi = {
  getAll: () => apiRequest('/resources'),
  search: (query) => apiRequest(`/resources/search?q=${encodeURIComponent(query)}`),
  create: (payload) => apiRequest('/resources', json('POST', payload)),
  update: (id, payload) => apiRequest(`/resources/${id}`, json('PUT', payload)),
  delete: (id) => apiRequest(`/resources/${id}`, { method: 'DELETE' }),
  updateStatus: (id, status, progressPercentage) => apiRequest(`/resources/${id}/status`, json('PATCH', { status, progressPercentage })),
  analyze: (id) => apiRequest(`/resources/${id}/analyze`, { method: 'POST' }),
  checkDuplicate: (payload) => apiRequest('/resources/check-duplicate', json('POST', payload)),
  getSimilar: (id) => apiRequest(`/resources/${id}/similar`),
};

export const flashcardApi = {
  generate: (resourceId, count = 10, regenerate = false) =>
    apiRequest(`/resources/${resourceId}/flashcards/generate`, json('POST', { count, regenerate })),
  getByResource: (resourceId) => apiRequest(`/resources/${resourceId}/flashcards`),
  delete: (id) => apiRequest(`/resources/flashcards/${id}`, { method: 'DELETE' }),
};

export const quizApi = {
  generate: (resourceId, count = 10, regenerate = false) =>
    apiRequest(`/resources/${resourceId}/quiz/generate`, json('POST', { count, regenerate })),
  getByResource: (resourceId) => apiRequest(`/resources/${resourceId}/quiz`),
  getById: (id) => apiRequest(`/resources/quizzes/${id}`),
  submitAttempt: (quizId, answers) => apiRequest(`/resources/quizzes/${quizId}/attempt`, json('POST', { answers })),
};

export const profileApi = {
  get: () => apiRequest('/resources/profile'),
  update: (payload) => apiRequest('/resources/profile', json('POST', payload)),
};
