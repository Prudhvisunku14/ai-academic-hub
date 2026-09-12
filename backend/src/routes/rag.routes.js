import { Router } from 'express';
import multer from 'multer';
import asyncHandler from '../utils/asyncHandler.js';
import { askQuestion, ingestPdf, summarizeDocument, generateQuiz, generateFlashcards } from '../services/ragClient.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

function resolveStudentId(req) {
  return (
    req.body?.student_id ||
    req.headers['x-student-id'] ||
    req.user?.id ||
    req.userId ||
    req.user?._id ||
    req.auth?.id ||
    null
  );
}

function getStudentId(req) {
  const studentId = resolveStudentId(req);

  if (studentId) {
    return String(studentId);
  }

  return `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

router.post('/pdfs/upload', upload.single('file'), asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  if (!req.file) {
    res.status(400);
    throw new Error('PDF file is required');
  }

  const result = await ingestPdf({
    studentId,
    title: req.body.title || req.file.originalname,
    fileBuffer: req.file.buffer,
    fileName: req.file.originalname,
  });

  res.json(result);
}));

router.post('/rag/upload', upload.single('file'), asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  if (!req.file) {
    res.status(400);
    throw new Error('PDF file is required');
  }

  const result = await ingestPdf({
    studentId,
    title: req.body.title || req.file.originalname,
    fileBuffer: req.file.buffer,
    fileName: req.file.originalname,
  });

  res.json(result);
}));

router.post('/assistant/ask', asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  if (!req.body.question) {
    res.status(400);
    throw new Error('Question is required');
  }

  const result = await askQuestion({
    studentId,
    question: req.body.question,
    documentId: req.body.documentId || null,
    systemPromptHint: req.body.systemPromptHint || '',
  });

  res.json(result);
}));

router.post('/rag/query', asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  if (!req.body.question) {
    res.status(400);
    throw new Error('Question is required');
  }

  const result = await askQuestion({
    studentId,
    question: req.body.question,
    documentId: req.body.documentId || null,
    systemPromptHint: req.body.systemPromptHint || '',
  });

  res.json(result);
}));

router.post('/assistant/summarize', asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  const result = await summarizeDocument({
    studentId,
    documentId: req.body.documentId || null,
  });

  res.json(result);
}));

router.post('/rag/summarize', asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  const result = await summarizeDocument({
    studentId,
    documentId: req.body.documentId || null,
  });

  res.json(result);
}));

router.post('/rag/quiz', asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  const result = await generateQuiz({
    studentId,
    documentId: req.body.documentId || null,
    topic: req.body.topic || '',
    count: req.body.count || 5,
    difficulty: req.body.difficulty || 'Medium'
  });

  res.json(result);
}));

router.post('/rag/flashcards', asyncHandler(async (req, res) => {
  const studentId = getStudentId(req);

  const result = await generateFlashcards({
    studentId,
    documentId: req.body.documentId || null,
    topic: req.body.topic || '',
    count: req.body.count || 6
  });

  res.json(result);
}));

export default router;

