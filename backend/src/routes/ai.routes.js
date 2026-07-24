import { Router } from 'express';
import { aiSearchValidation, searchResourcesWithAI, summarizeResources } from '../controllers/ai.controller.js';

const router = Router();

router.post('/search-resources', aiSearchValidation, searchResourcesWithAI);
router.post('/summarize', aiSearchValidation, summarizeResources);

export default router;
