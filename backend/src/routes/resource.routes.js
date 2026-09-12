import { Router } from 'express';
import { body } from 'express-validator';
import {
  createResource,
  deleteResource,
  getResourceById,
  getResources,
  searchResources,
  updateResource,
  updateResourceStatus,
  analyzeResource,
  checkDuplicate,
  getSimilarResources,
  getProfile,
  updateProfile,
} from '../controllers/resource.controller.js';
import {
  generateResourceFlashcards,
  getResourceFlashcards,
  deleteFlashcard,
} from '../controllers/flashcard.controller.js';
import {
  generateResourceQuiz,
  getResourceQuiz,
  getQuizById,
  submitQuizAttempt,
} from '../controllers/quiz.controller.js';
import { RESOURCE_CATEGORIES } from '../../database/resource.model.js';

const router = Router();

const resourceValidation = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ min: 2, max: 140 }),
  body('link').trim().notEmpty().withMessage('Link is required').isURL({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: false,
  }).withMessage('Please enter a valid URL'),
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Category is required')
    .isIn(RESOURCE_CATEGORIES)
    .withMessage('Please select a valid category'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 500 }).withMessage('Description must not exceed 500 characters'),
  body('tags').optional(),
];

// ── Profile ───────────────────────────────────────────────
router.get('/profile', getProfile);
router.post('/profile', updateProfile);

// ── Resource Search ──────────────────────────────────────
router.get('/search', searchResources);

// ── Duplicate Detection ──────────────────────────────────
router.post('/check-duplicate', checkDuplicate);

// ── Standalone Flashcard & Quiz Routes ──────────────────
router.delete('/flashcards/:id', deleteFlashcard);
router.get('/quizzes/:id', getQuizById);
router.post('/quizzes/:id/attempt', submitQuizAttempt);

// ── CRUD Resources ────────────────────────────────────────
router.get('/', getResources);
router.get('/:id', getResourceById);
router.post('/', resourceValidation, createResource);
router.put('/:id', resourceValidation, updateResource);
router.delete('/:id', deleteResource);

// ── Resource Feature Endpoints ────────────────────────────
router.patch('/:id/status', updateResourceStatus);
router.post('/:id/analyze', analyzeResource);
router.get('/:id/similar', getSimilarResources);

// ── Flashcard Endpoints ────────────────────────────────────
router.post('/:id/flashcards/generate', generateResourceFlashcards);
router.get('/:id/flashcards', getResourceFlashcards);

// ── Quiz Endpoints ─────────────────────────────────────────
router.post('/:id/quiz/generate', generateResourceQuiz);
router.get('/:id/quiz', getResourceQuiz);

export default router;
