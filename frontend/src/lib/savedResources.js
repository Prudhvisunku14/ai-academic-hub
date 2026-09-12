/**
 * savedResources.js
 * LocalStorage-backed service for saving, searching, and managing AI responses.
 */

const STORAGE_KEY = 'ai_saved_resources';

export function getAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function save(item) {
  const all = getAll();
  const existing = all.find((r) => r.id === item.id);
  if (existing) {
    // update
    const updated = all.map((r) => (r.id === item.id ? { ...r, ...item } : r));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return item.id;
  }
  const entry = {
    id: item.id || crypto.randomUUID(),
    title: item.title || 'Untitled',
    question: item.question || '',
    answer: item.answer || '',
    documentId: item.documentId || null,
    templateId: item.templateId || 'default',
    tags: item.tags || [],
    pinned: item.pinned || false,
    createdAt: item.createdAt || new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...all]));
  return entry.id;
}

export function remove(id) {
  const updated = getAll().filter((r) => r.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function togglePin(id) {
  const updated = getAll().map((r) =>
    r.id === id ? { ...r, pinned: !r.pinned } : r,
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function rename(id, newTitle) {
  const updated = getAll().map((r) =>
    r.id === id ? { ...r, title: newTitle } : r,
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function search(query) {
  if (!query) return getAll();
  const q = query.toLowerCase();
  return getAll().filter(
    (r) =>
      r.title?.toLowerCase().includes(q) ||
      r.question?.toLowerCase().includes(q) ||
      r.answer?.toLowerCase().includes(q) ||
      r.tags?.some((t) => t.toLowerCase().includes(q)),
  );
}

export function exportAsMarkdown(item) {
  return [
    `# ${item.title}`,
    '',
    `**Question:** ${item.question}`,
    `**Date:** ${new Date(item.createdAt).toLocaleDateString()}`,
    '',
    '---',
    '',
    item.answer,
  ].join('\n');
}
