/** Quiz generation (via the RAG service, grounded in the resource's indexed PDF), retrieval and scoring. */
import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import Resource from '../../database/resource.model.js';
import { Quiz, QuizAttempt } from '../../database/quiz.model.js';
import { findOwnedFile } from '../services/files.service.js';
import * as rag from '../services/ragClient.js';

const badId = (res, what) => {
  res.status(400);
  throw new Error(`Invalid ${what} id`);
};

export const requireIndexedDocument = async (req, res, resource) => {
  const file = resource.fileId ? await findOwnedFile(resource.fileId, req.user.id) : null;
  if (!file || file.kind !== 'pdf') {
    res.status(422);
    throw new Error('AI study tools need an uploaded PDF. Attach a PDF to this resource first.');
  }
  if (file.ragStatus !== 'ready') {
    res.status(422);
    throw new Error(`This PDF is not indexed for AI features${file.ragError ? ` (${file.ragError})` : ''}. Re-upload it to try again.`);
  }
  return file;
};

export const ownedResourceOr404 = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) badId(res, 'resource');
  const resource = await Resource.findOne({ _id: req.params.id, owner: req.user.id });
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }
  return resource;
};

// POST /api/resources/:id/quiz/generate
export const generateResourceQuiz = asyncHandler(async (req, res) => {
  const resource = await ownedResourceOr404(req, res);
  const count = [5, 10, 15].includes(parseInt(req.body.count, 10)) ? parseInt(req.body.count, 10) : 10;

  if (!req.body.regenerate) {
    const existing = await Quiz.findOne({ resourceId: resource._id, owner: req.user.id }).sort({ createdAt: -1 });
    if (existing) {
      return res.status(200).json({ success: true, data: existing, message: 'Existing quiz retrieved', cached: true });
    }
  }

  const file = await requireIndexedDocument(req, res, resource);
  const out = await rag.generateQuiz({ userId: req.user.id, documentId: String(file._id), count, difficulty: 'Medium' });

  const quiz = await Quiz.create({
    owner: req.user.id,
    resourceId: resource._id,
    title: `Quiz: ${resource.title}`,
    questions: out.quizzes,
  });

  res.status(201).json({
    success: true,
    data: quiz,
    cached: false,
    partial: out.status === 'partial',
    message: out.status === 'partial'
      ? `Only ${out.returned} of ${out.requested} questions passed validation against the document.`
      : `Quiz generated with ${quiz.questions.length} questions`,
  });
});

// GET /api/resources/:id/quiz
export const getResourceQuiz = asyncHandler(async (req, res) => {
  const resource = await ownedResourceOr404(req, res);
  const quiz = await Quiz.findOne({ resourceId: resource._id, owner: req.user.id }).sort({ createdAt: -1 });
  res.status(200).json({ success: true, data: quiz || null, ...(quiz ? {} : { message: 'No quiz generated yet for this resource' }) });
});

const ownedQuiz = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) badId(res, 'quiz');
  const quiz = await Quiz.findOne({ _id: req.params.id, owner: req.user.id });
  if (!quiz) {
    res.status(404);
    throw new Error('Quiz not found');
  }
  return quiz;
};

// GET /api/resources/quizzes/:id
export const getQuizById = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: await ownedQuiz(req, res) });
});

// POST /api/resources/quizzes/:id/attempt
export const submitQuizAttempt = asyncHandler(async (req, res) => {
  const quiz = await ownedQuiz(req, res);
  const { answers } = req.body;
  if (!Array.isArray(answers) || answers.length > quiz.questions.length || !answers.every((a) => Number.isInteger(a))) {
    res.status(400);
    throw new Error('answers must be an array of selected option indices');
  }

  let score = 0;
  const results = quiz.questions.map((q, i) => {
    const selected = answers[i] ?? -1;
    const isCorrect = selected === q.correctAnswer;
    if (isCorrect) score++;
    return {
      question: q.question,
      selectedAnswer: selected,
      correctAnswer: q.correctAnswer,
      isCorrect,
      explanation: q.explanation,
      topic: q.topic,
      source: q.source,
    };
  });

  const attempt = await QuizAttempt.create({
    owner: req.user.id,
    quizId: quiz._id,
    resourceId: quiz.resourceId,
    answers,
    score,
    total: quiz.questions.length,
    completedAt: new Date(),
  });

  const topicsToReview = [...new Set(results.filter((r) => !r.isCorrect && r.topic).map((r) => r.topic))];

  res.status(200).json({
    success: true,
    data: {
      attemptId: attempt._id,
      score,
      total: quiz.questions.length,
      accuracy: Math.round((score / quiz.questions.length) * 100),
      topicsToReview,
      results,
    },
    message: `Quiz completed: ${score}/${quiz.questions.length}`,
  });
});
