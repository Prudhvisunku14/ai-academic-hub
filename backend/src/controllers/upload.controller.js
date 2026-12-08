import asyncHandler from '../utils/asyncHandler.js';
import { contentUrlFor, indexFile, storeFile, destroyFile } from '../services/files.service.js';

const fileResponse = (req, file, rag) => ({
  success: true,
  fileId: file._id,
  fileUrl: contentUrlFor(req, file._id),
  fileName: file.fileName,
  fileSize: file.fileSize,
  mimeType: file.mimeType,
  kind: file.kind,
  storageProvider: file.storageProvider,
  uploadedAt: file.uploadDate,
  rag,
});

/** POST /api/upload — private file storage for resources. PDFs are also indexed for RAG. */
export const handleFileUpload = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error('No file attached (multipart field "file").');
  }
  const file = await storeFile({ userId: req.user.id, buffer: req.file.buffer, originalName: req.file.originalname });

  let rag = { status: 'none' };
  if (file.kind === 'pdf') {
    try {
      await indexFile(file, req.file.buffer, file.originalName);
      rag = { status: 'ready', chunk_count: file.chunkCount, page_count: file.pageCount };
    } catch (e) {
      // The file is safely stored; AI features for it are unavailable and we say so.
      rag = { status: 'failed', code: e.code, message: e.message };
    }
  }
  res.status(201).json(fileResponse(req, file, rag));
});

/** POST /api/rag/upload — assistant upload. Must be a PDF and MUST be indexed or it is rolled back. */
export const handleAssistantUpload = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error('PDF file is required');
  }
  const file = await storeFile({ userId: req.user.id, buffer: req.file.buffer, originalName: req.file.originalname });
  if (file.kind !== 'pdf') {
    await destroyFile(file);
    res.status(415);
    throw new Error('The AI assistant accepts PDF files only.');
  }
  const title = String(req.body.title || file.originalName).slice(0, 250);
  let out;
  try {
    out = await indexFile(file, req.file.buffer, title);
  } catch (e) {
    await destroyFile(file).catch(() => {});
    throw e;
  }
  res.status(201).json({
    ...out,
    success: true,
    documentId: String(file._id),
    fileId: String(file._id),
    title,
  });
});
