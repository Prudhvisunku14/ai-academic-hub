import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import asyncHandler from '../utils/asyncHandler.js';
import { upload } from './upload.routes.js';
import { handleAssistantUpload } from '../controllers/upload.controller.js';
import * as rag from '../services/ragClient.js';
import { findOwnedFile, destroyFile } from '../services/files.service.js';

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 10000 : 30,
  keyGenerator: (req) => req.user?.id || 'anon',
  validate: { keyGeneratorIpFallback: false },
  message: { success: false, message: 'Too many AI requests. Please slow down.' },
});

const need = (res, cond, msg) => {
  if (!cond) {
    res.status(400);
    throw new Error(msg);
  }
};

router.post('/rag/upload', upload.single('file'), asyncHandler(handleAssistantUpload));

router.get('/rag/documents', asyncHandler(async (req, res) => {
  res.json(await rag.listDocuments(req.user.id));
}));

router.delete('/rag/documents/:id', asyncHandler(async (req, res) => {
  const file = await findOwnedFile(req.params.id, req.user.id);
  if (!file) {
    res.status(404);
    throw new Error('Document not found');
  }
  await destroyFile(file);
  res.json({ success: true });
}));

// Grounded (document / whole-library) question answering. `mode: "general"` is an explicit,
// separately-labelled ungrounded answer.
router.post('/rag/query', aiLimiter, asyncHandler(async (req, res) => {
  const question = String(req.body.question || '').trim();
  need(res, question, 'Question is required');
  const mode = req.body.mode === 'general' ? 'general' : 'grounded';
  const result = await rag.askQuestion({
    userId: req.user.id,
    question,
    documentId: req.body.documentId || null,
    mode,
    systemPromptHint: req.body.systemPromptHint,
  });
  res.json({ ...result, message: result.answer });
}));

router.post('/rag/summarize', aiLimiter, asyncHandler(async (req, res) => {
  need(res, req.body.documentId, 'documentId is required');
  res.json(await rag.summarizeDocument({ userId: req.user.id, documentId: String(req.body.documentId) }));
}));

router.post('/rag/quiz', aiLimiter, asyncHandler(async (req, res) => {
  need(res, req.body.documentId, 'documentId is required');
  res.json(await rag.generateQuiz({
    userId: req.user.id,
    documentId: String(req.body.documentId),
    topic: String(req.body.topic || '').slice(0, 200),
    count: Math.min(Math.max(parseInt(req.body.count, 10) || 5, 1), 20),
    difficulty: ['Easy', 'Medium', 'Hard'].includes(req.body.difficulty) ? req.body.difficulty : 'Medium',
  }));
}));

router.post('/rag/flashcards', aiLimiter, asyncHandler(async (req, res) => {
  need(res, req.body.documentId, 'documentId is required');
  res.json(await rag.generateFlashcards({
    userId: req.user.id,
    documentId: String(req.body.documentId),
    topic: String(req.body.topic || '').slice(0, 200),
    count: Math.min(Math.max(parseInt(req.body.count, 10) || 6, 1), 30),
  }));
}));

export default router;
