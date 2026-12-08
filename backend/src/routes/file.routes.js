import { Router } from 'express';
import { deleteFile, getFileContent } from '../controllers/file.controller.js';

const router = Router();
router.get('/:id/content', getFileContent);
router.delete('/:id', deleteFile);
export default router;
