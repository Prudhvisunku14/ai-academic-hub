import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { handleFileUpload } from '../controllers/upload.controller.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1, fields: 10 },
});

const router = Router();
router.post('/', upload.single('file'), handleFileUpload);
export default router;
