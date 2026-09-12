const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:9050/api';

// Debug: log the resolved API base URL on app load
console.log('[API] Base URL:', API_BASE_URL);

const handleResponse = async (response) => {
  let data;

  try {
    data = await response.json();
  } catch {
    console.error('[API] Failed to parse JSON response:', response.status, response.statusText);
    throw new Error('Server returned an invalid response');
  }

  if (!response.ok) {
    const errorMessage = data.message || `Request failed with status ${response.status}`;
    console.error('[API] Error response:', response.status, errorMessage, data);
    throw new Error(errorMessage);
  }

  return data;
};

const apiRequest = async (url, options = {}) => {
  console.log(`[API] ${options.method || 'GET'} ${url}`, options.body ? '[Payload Attached]' : '');

  try {
    const response = await fetch(url, options);
    const data = await handleResponse(response);
    console.log(`[API] ✅ Success:`, data);
    return data;
  } catch (error) {
    console.error(`[API] ❌ Failed: ${options.method || 'GET'} ${url}`, error.message);
    throw error;
  }
};

export const uploadApi = {
  uploadFile: (fileData, fileName) =>
    apiRequest(`${API_BASE_URL}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileData, fileName }),
    }),
  uploadRagPdf: (file, title, studentId) => {
    const formData = new FormData();
    formData.append('file', file);
    if (title) {
      formData.append('title', title);
    }
    if (studentId) {
      formData.append('student_id', studentId);
    }

    return apiRequest(`${API_BASE_URL}/rag/upload`, {
      method: 'POST',
      body: formData,
    });
  },
};

export const aiApi = {
  searchResources: (query) =>
    apiRequest(`${API_BASE_URL}/ai/search-resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    }),
  queryRag: (question, documentId = null, studentId, systemPromptHint = '') =>
    apiRequest(`${API_BASE_URL}/rag/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, documentId, student_id: studentId, systemPromptHint }),
    }),
  summarizeRag: (documentId, studentId, systemPromptHint = '') =>
    apiRequest(`${API_BASE_URL}/rag/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentId, student_id: studentId, systemPromptHint }),
    }),
  generateQuizRag: (topic = '', count = 5, difficulty = 'Medium', documentId = null, studentId) =>
    apiRequest(`${API_BASE_URL}/rag/quiz`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, count, difficulty, documentId, student_id: studentId }),
    }),
  generateFlashcardsRag: (topic = '', count = 6, documentId = null, studentId) =>
    apiRequest(`${API_BASE_URL}/rag/flashcards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, count, documentId, student_id: studentId }),
    }),
};

export const resourceApi = {
  getAll: () => apiRequest(`${API_BASE_URL}/resources`),
  search: (query) => apiRequest(`${API_BASE_URL}/resources/search?q=${encodeURIComponent(query)}`),
  create: (payload) =>
    apiRequest(`${API_BASE_URL}/resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    apiRequest(`${API_BASE_URL}/resources/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  delete: (id) =>
    apiRequest(`${API_BASE_URL}/resources/${id}`, {
      method: 'DELETE',
    }),
  updateStatus: (id, status, progressPercentage) =>
    apiRequest(`${API_BASE_URL}/resources/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, progressPercentage }),
    }),
  analyze: (id) =>
    apiRequest(`${API_BASE_URL}/resources/${id}/analyze`, {
      method: 'POST',
    }),
  checkDuplicate: (payload) =>
    apiRequest(`${API_BASE_URL}/resources/check-duplicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getSimilar: (id) => apiRequest(`${API_BASE_URL}/resources/${id}/similar`),
};

export const flashcardApi = {
  generate: (resourceId, count = 10, regenerate = false) =>
    apiRequest(`${API_BASE_URL}/resources/${resourceId}/flashcards/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count, regenerate }),
    }),
  getByResource: (resourceId) => apiRequest(`${API_BASE_URL}/resources/${resourceId}/flashcards`),
  delete: (id) =>
    apiRequest(`${API_BASE_URL}/resources/flashcards/${id}`, {
      method: 'DELETE',
    }),
};

export const quizApi = {
  generate: (resourceId, count = 10, regenerate = false) =>
    apiRequest(`${API_BASE_URL}/resources/${resourceId}/quiz/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count, regenerate }),
    }),
  getByResource: (resourceId) => apiRequest(`${API_BASE_URL}/resources/${resourceId}/quiz`),
  getById: (id) => apiRequest(`${API_BASE_URL}/resources/quizzes/${id}`),
  submitAttempt: (quizId, answers) =>
    apiRequest(`${API_BASE_URL}/resources/quizzes/${quizId}/attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    }),
};

export const profileApi = {
  get: () => apiRequest(`${API_BASE_URL}/resources/profile`),
  update: (payload) =>
    apiRequest(`${API_BASE_URL}/resources/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
