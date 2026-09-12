/**
 * quiz.controller.js
 *
 * Handles quiz generation, retrieval, and attempt scoring.
 */
import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import Resource from '../../database/resource.model.js';
import { Quiz, QuizAttempt } from '../../database/quiz.model.js';
import { generateQuiz } from '../services/quiz.service.js';

// POST /api/resources/:id/quiz/generate
export const generateResourceQuiz = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const resource = await Resource.findById(req.params.id);
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  const content = resource.extractedText || resource.description || resource.aiSummary || '';
  if (!content || content.trim().length < 50) {
    res.status(400);
    throw new Error(
      'This resource does not have enough text content for quiz generation. Please upload a PDF with readable text or add a description.',
    );
  }

  const count = [5, 10, 15].includes(parseInt(req.body.count)) ? parseInt(req.body.count) : 10;

  // Check cached quiz
  if (!req.body.regenerate) {
    const existing = await Quiz.findOne({ resourceId: resource._id }).sort({ createdAt: -1 });
    if (existing) {
      return res.status(200).json({
        success: true,
        data: existing,
        message: 'Existing quiz retrieved',
        cached: true,
      });
    }
  }

  console.log(`[Quiz] Generating ${count}-question quiz for resource: "${resource.title}"`);

  const questionsData = await generateQuiz(resource.title, content, count);

  if (questionsData.length < 1) {
    res.status(500);
    throw new Error('AI could not generate valid quiz questions from this content.');
  }

  const quiz = await Quiz.create({
    resourceId: resource._id,
    title: `Quiz: ${resource.title}`,
    questions: questionsData,
  });

  console.log(`[Quiz] Created quiz with ${quiz.questions.length} questions for "${resource.title}"`);

  res.status(201).json({
    success: true,
    data: quiz,
    message: `Quiz generated with ${quiz.questions.length} questions`,
    cached: false,
  });
});

// GET /api/resources/:id/quiz
export const getResourceQuiz = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const quiz = await Quiz.findOne({ resourceId: req.params.id }).sort({ createdAt: -1 });

  if (!quiz) {
    return res.status(200).json({
      success: true,
      data: null,
      message: 'No quiz generated yet for this resource',
    });
  }

  res.status(200).json({
    success: true,
    data: quiz,
  });
});

// GET /api/quizzes/:id
export const getQuizById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid quiz id');
  }

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    res.status(404);
    throw new Error('Quiz not found');
  }

  res.status(200).json({
    success: true,
    data: quiz,
  });
});

// POST /api/quizzes/:id/attempt
export const submitQuizAttempt = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid quiz id');
  }

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    res.status(404);
    throw new Error('Quiz not found');
  }

  const { answers } = req.body;
  if (!Array.isArray(answers)) {
    res.status(400);
    throw new Error('answers must be an array of selected option indices');
  }

  // Score the attempt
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
    };
  });

  const attempt = await QuizAttempt.create({
    quizId: quiz._id,
    resourceId: quiz.resourceId,
    answers,
    score,
    total: quiz.questions.length,
    completedAt: new Date(),
  });

  // Identify topics to review (questions answered incorrectly)
  const topicsToReview = [
    ...new Set(
      results
        .filter((r) => !r.isCorrect && r.topic)
        .map((r) => r.topic),
    ),
  ];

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
