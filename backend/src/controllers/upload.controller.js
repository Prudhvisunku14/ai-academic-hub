import path from 'path';
import fs from 'fs';
import asyncHandler from '../utils/asyncHandler.js';
import { uploadFileToSupabase } from '../services/supabaseStorage.service.js';

export const handleFileUpload = asyncHandler(async (req, res) => {
  let originalName = 'uploaded-document.pdf';
  let mimeType = 'application/pdf';
  let buffer = null;

  if (req.file) {
    originalName = req.file.originalname || req.file.filename;
    mimeType = req.file.mimetype || 'application/pdf';
    buffer = req.file.buffer || fs.readFileSync(req.file.path);
  } else if (req.body.fileData) {
    const matches = req.body.fileData.match(/^data:(.*?);base64,(.*)$/);
    if (matches) {
      mimeType = matches[1] || 'application/pdf';
      buffer = Buffer.from(matches[2], 'base64');
    } else {
      buffer = Buffer.from(req.body.fileData, 'base64');
    }
    originalName = req.body.fileName || `doc-${Date.now()}.pdf`;
  } else {
    res.status(400);
    throw new Error('No file attached or fileData base64 provided.');
  }

  // Validate PDF/Document size (50MB max)
  if (buffer.length > 50 * 1024 * 1024) {
    res.status(400);
    throw new Error('File size exceeds the 50 MB limit.');
  }

  // Fallback local save as backup
  const uploadDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const localFileName = `${Date.now()}_${originalName.replace(/[^a-zA-Z0-9_.-]/g, '_')}`;
  const localFilePath = path.join(uploadDir, localFileName);
  fs.writeFileSync(localFilePath, buffer);

  const protocol = req.protocol;
  const host = req.get('host');
  const localUrl = `${protocol}://${host}/uploads/${localFileName}`;

  // Primary: Upload to Supabase Storage bucket 'academic-files'
  const uploadResult = await uploadFileToSupabase({
    buffer,
    originalName,
    mimeType,
    username: req.body.username || 'student',
    resourceId: req.body.resourceId || null,
    owner: req.body.owner || null,
  });

  const finalFileUrl = uploadResult.fileUrl || localUrl;
  const storageProvider = uploadResult.storageProvider || 'local';

  res.status(200).json({
    success: true,
    fileId: uploadResult.fileDoc?._id,
    fileUrl: finalFileUrl,
    fileName: uploadResult.fileDoc?.fileName || localFileName,
    fileSize: uploadResult.fileDoc?.fileSize || `${(buffer.length / (1024 * 1024)).toFixed(2)} MB`,
    mimeType,
    storageProvider,
    uploadedAt: new Date().toISOString(),
  });
});
