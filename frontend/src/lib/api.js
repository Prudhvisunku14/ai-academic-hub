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
};

export const aiApi = {
  searchResources: (query) =>
    apiRequest(`${API_BASE_URL}/ai/search-resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    }),
  summarize: (query) =>
    apiRequest(`${API_BASE_URL}/ai/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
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

