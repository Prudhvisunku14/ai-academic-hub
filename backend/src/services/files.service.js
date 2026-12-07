import crypto from 'crypto';
import mongoose from 'mongoose';
import File from '../../database/file.model.js';
import { env } from '../config/env.js';
import { sniffFile, safeBaseName } from '../utils/fileValidation.js';
import { extractTextFromPdf } from './pdfExtractor.service.js';
import { getObject, putObject, removeObject } from './storage.service.js';
import * as rag from './ragClient.js';

export const contentUrlFor = (req, fileId) => `${req.protocol}://${req.get('host')}/api/files/${fileId}/content`;

/**
 * Validate -> store privately -> record metadata (owner scoped) -> (PDF) extract text.
 * Throws on storage/DB failure and cleans up anything it already wrote.
 */
export const storeFile = async ({ userId, buffer, originalName }) => {
  const info = sniffFile(buffer, originalName);
  const _id = new mongoose.Types.ObjectId();
  const storagePath = `${userId}/${_id}${info.ext}`;

  await putObject(storagePath, buffer, info.mime);

  let extractedText = '';
  let pageCount = 0;
  if (info.kind === 'pdf') {
    const r = await extractTextFromPdf(buffer);
    if (r.success) extractedText = r.text;
    pageCount = r.pages || 0;
  } else if (info.kind === 'text') {
    extractedText = buffer.toString('utf8').slice(0, 1_000_000);
  }

  try {
    const doc = await File.create({
      _id,
      owner: userId,
      storagePath,
      storageProvider: env.storageDriver,
      sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      kind: info.kind,
      fileName: `${safeBaseName(originalName)}${info.ext}`,
      originalName: String(originalName || '').slice(0, 250),
      mimeType: info.mime,
      extension: info.ext.slice(1),
      fileSize: `${(buffer.length / (1024 * 1024)).toFixed(2)} MB`,
      extractedText,
      pageCount,
    });
    return doc;
  } catch (e) {
    await removeObject(storagePath).catch(() => {});
    throw e;
  }
};

/** Index a stored PDF in the RAG service. Records the outcome on the File document. */
export const indexFile = async (file, buffer, title) => {
  try {
    const out = await rag.ingestPdf({
      userId: String(file.owner),
      documentId: String(file._id),
      title: title || file.originalName || file.fileName,
      fileBuffer: buffer,
      fileName: file.originalName || file.fileName,
    });
    file.ragStatus = 'ready';
    file.ragError = '';
    file.pageCount = out.page_count || file.pageCount;
    file.chunkCount = out.chunk_count || 0;
    await file.save();
    return out;
  } catch (e) {
    file.ragStatus = 'failed';
    file.ragError = String(e.message || '').slice(0, 300);
    await file.save().catch(() => {});
    throw e;
  }
};

export const loadFileBuffer = (file) => getObject(file.storagePath);

/** Delete storage object, RAG index and metadata. Storage/DB errors surface; RAG cleanup is best effort. */
export const destroyFile = async (file) => {
  await removeObject(file.storagePath);
  if (file.ragStatus !== 'none') {
    await rag.deleteDocument(String(file.owner), String(file._id)).catch((e) =>
      console.warn(`[files] RAG cleanup failed for ${file._id}: ${e.message}`),
    );
  }
  await File.deleteOne({ _id: file._id, owner: file.owner });
};

export const findOwnedFile = (id, userId) =>
  mongoose.Types.ObjectId.isValid(id) ? File.findOne({ _id: id, owner: userId }) : null;
