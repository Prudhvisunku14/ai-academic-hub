import asyncHandler from '../utils/asyncHandler.js';
import { destroyFile, findOwnedFile, loadFileBuffer } from '../services/files.service.js';
import Resource from '../../database/resource.model.js';

export const getFileContent = asyncHandler(async (req, res) => {
  const file = await findOwnedFile(req.params.id, req.user.id);
  if (!file) {
    res.status(404);
    throw new Error('File not found');
  }
  const buffer = await loadFileBuffer(file);
  const inline = file.kind === 'pdf';
  res.set({
    'Content-Type': file.mimeType,
    'Content-Length': buffer.length,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${file.fileName}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  res.send(buffer);
});

export const deleteFile = asyncHandler(async (req, res) => {
  const file = await findOwnedFile(req.params.id, req.user.id);
  if (!file) {
    res.status(404);
    throw new Error('File not found');
  }
  if (await Resource.exists({ owner: req.user.id, fileId: file._id })) {
    res.status(409);
    throw new Error('This file is attached to a resource. Delete the resource instead.');
  }
  await destroyFile(file);
  res.json({ success: true });
});
