import { createRequire } from 'module';

// pdf-parse is CommonJS; load via createRequire in this ESM project.
const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

const MAX_CHARS = 1_000_000;

/**
 * Extract plain text from a PDF Buffer.
 * Accepts ONLY a Buffer that the server itself validated: no URLs, no file paths and no base64
 * strings (those were path-traversal / SSRF vectors).
 */
export const extractTextFromPdf = async (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { text: '', pages: 0, success: false, error: 'No PDF data provided.' };
  }
  try {
    const parsed = await pdfParse(buffer);
    const text = (parsed.text || '').replace(/\s+\n/g, '\n').trim().slice(0, MAX_CHARS);
    if (!text) {
      return { text: '', pages: parsed.numpages || 0, success: false, error: 'This PDF contains no extractable text (it may be scanned).' };
    }
    return { text, pages: parsed.numpages || 1, success: true };
  } catch (e) {
    return { text: '', pages: 0, success: false, error: `Could not parse PDF: ${e.message}` };
  }
};
