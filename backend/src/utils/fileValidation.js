import path from 'path';

const err = (status, message) => Object.assign(new Error(message), { statusCode: status });

/** Identify an upload by its CONTENT (magic bytes), not just its name or client-declared mime type. */
export const sniffFile = (buffer, originalName = '') => {
  if (!buffer || buffer.length === 0) throw err(400, 'The uploaded file is empty.');
  const ext = path.extname(originalName).toLowerCase();

  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return { kind: 'pdf', ext: '.pdf', mime: 'application/pdf' };
  }
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04 && ext === '.docx') {
    return { kind: 'docx', ext: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  }
  if (['.md', '.markdown', '.txt'].includes(ext) && !buffer.subarray(0, 8000).includes(0)) {
    return { kind: 'text', ext, mime: 'text/plain; charset=utf-8' };
  }
  throw err(415, 'Unsupported or corrupted file. Allowed: PDF, DOCX, Markdown/text.');
};

export const safeBaseName = (name = 'document') =>
  path.basename(name, path.extname(name)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'document';
