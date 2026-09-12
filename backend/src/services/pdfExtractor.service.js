import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

// pdf-parse is a CommonJS module — must be loaded via createRequire in an ESM project
const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

/**
 * Extract plain text from a PDF source.
 * The source can be:
 * 1. A Buffer
 * 2. A base64 string starting with "data:application/pdf;base64," or raw base64
 * 3. A local file path
 * 4. A remote URL (HTTP/HTTPS)
 */
export const extractTextFromPdf = async (source, title = 'Unnamed PDF') => {
  try {
    let buffer = null;
    console.log(`[PDF PROCESS: PDF found] Processing text extraction for: "${title}"`);

    if (Buffer.isBuffer(source)) {
      console.log('[PDF PROCESS: PDF downloaded] PDF source is already a Buffer.');
      buffer = source;
    } else if (typeof source === 'string') {
      if (source.startsWith('data:')) {
        console.log('[PDF PROCESS: PDF downloaded] PDF parsed from data URI base64.');
        const matches = source.match(/^data:(.*?);base64,(.*)$/);
        const base64Str = matches ? matches[2] : source.split(';base64,')[1] || source;
        buffer = Buffer.from(base64Str, 'base64');
      } else if (source.startsWith('http://') || source.startsWith('https://')) {
        // If it points to the local server, try reading the file directly from uploads folder to save HTTP overhead
        const uploadsMatch = source.match(/\/uploads\/([^/]+)$/);
        if (uploadsMatch) {
          const localPath = path.join(process.cwd(), 'uploads', uploadsMatch[1]);
          if (fs.existsSync(localPath)) {
            console.log(`[PDF PROCESS: PDF downloaded] PDF loaded locally from shortcut: ${localPath}`);
            buffer = fs.readFileSync(localPath);
          }
        }

        if (!buffer) {
          console.log(`[PDF PROCESS: PDF downloaded] Downloading PDF from URL: ${source}`);
          const response = await fetch(source);
          if (!response.ok) {
            throw new Error(`Failed to fetch remote PDF: HTTP ${response.status} ${response.statusText}`);
          }
          const arrayBuffer = await response.arrayBuffer();
          buffer = Buffer.from(arrayBuffer);
          console.log('[PDF PROCESS: PDF downloaded] PDF download complete.');
        }
      } else {
        // Try reading as a local file path
        const resolvedPath = path.isAbsolute(source) ? source : path.resolve(process.cwd(), source);
        if (fs.existsSync(resolvedPath)) {
          console.log(`[PDF PROCESS: PDF downloaded] PDF read from local file path: ${resolvedPath}`);
          buffer = fs.readFileSync(resolvedPath);
        } else {
          // Assume raw base64 string
          console.log('[PDF PROCESS: PDF downloaded] PDF parsed from raw base64 string.');
          buffer = Buffer.from(source, 'base64');
        }
      }
    }

    if (!buffer || buffer.length === 0) {
      throw new Error('Unable to resolve PDF source to a valid buffer.');
    }

    let parsedData = { numpages: 1, text: '' };
    try {
      parsedData = await pdfParse(buffer);
    } catch (parseErr) {
      console.warn('[PDF PROCESS: Parse Error] pdf-parse failed:', parseErr.message);
      return {
        text: '',
        pages: 0,
        success: false,
        error: `Could not parse PDF text: ${parseErr.message}`,
      };
    }

    const pageCount = parsedData.numpages || 1;
    const extractedText = (parsedData.text || '').trim();

    if (!extractedText) {
      console.warn('[PDF PROCESS: Warning] PDF contains no extractable text.');
      return {
        text: '',
        pages: pageCount,
        success: false,
        error: 'This PDF contains no extractable text (it may be scanned or image-based).',
      };
    }
    
    console.log(`[PDF PROCESS: Text extracted] Successfully extracted text using pdf-parse.`);
    console.log(`[PDF PROCESS: Number of characters/pages extracted] Pages: ${pageCount}, Characters: ${extractedText.length}`);
    return {
      text: extractedText,
      pages: pageCount,
      success: true,
    };
  } catch (err) {
    console.error('[PDF PROCESS: Error] Failed to extract text from PDF:', err.message);
    return {
      text: '',
      pages: 0,
      success: false,
      error: err.message,
    };
  }
};
