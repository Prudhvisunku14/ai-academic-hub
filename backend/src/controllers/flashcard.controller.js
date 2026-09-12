/**
 * flashcard.controller.js
 *
 * Handles flashcard generation, retrieval, and deletion.
 */
import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import Resource from '../../database/resource.model.js';
import Flashcard from '../../database/flashcard.model.js';
import { generateFlashcards } from '../services/flashcard.service.js';

// POST /api/resources/:id/flashcards/generate
export const generateResourceFlashcards = asyncHandler(async (req, res) => {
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
      'This resource does not have enough text content for flashcard generation. Please upload a PDF with readable text or add a description.',
    );
  }

  const count = Math.min(Math.max(parseInt(req.body.count) || 10, 5), 20);

  // Delete existing flashcards for this resource (regenerate)
  if (req.body.regenerate) {
    await Flashcard.deleteMany({ resourceId: resource._id });
  }

  // Check if flashcards already exist
  const existing = await Flashcard.find({ resourceId: resource._id }).sort({ createdAt: -1 });
  if (existing.length > 0 && !req.body.regenerate) {
    return res.status(200).json({
      success: true,
      data: existing,
      message: `${existing.length} flashcards already exist for this resource`,
      cached: true,
    });
  }

  console.log(`[Flashcard] Generating ${count} flashcards for resource: "${resource.title}"`);

  const flashcardsData = await generateFlashcards(resource.title, content, count);

  const flashcards = await Flashcard.insertMany(
    flashcardsData.map((card) => ({
      resourceId: resource._id,
      question: card.question,
      answer: card.answer,
      topic: card.topic,
      difficulty: card.difficulty,
    })),
  );

  console.log(`[Flashcard] Created ${flashcards.length} flashcards for resource "${resource.title}"`);

  res.status(201).json({
    success: true,
    data: flashcards,
    message: `Generated ${flashcards.length} flashcards successfully`,
    cached: false,
  });
});

// GET /api/resources/:id/flashcards
export const getResourceFlashcards = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const flashcards = await Flashcard.find({ resourceId: req.params.id }).sort({ createdAt: 1 });

  res.status(200).json({
    success: true,
    data: flashcards,
    count: flashcards.length,
  });
});

// DELETE /api/flashcards/:id
export const deleteFlashcard = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid flashcard id');
  }

  const flashcard = await Flashcard.findByIdAndDelete(req.params.id);
  if (!flashcard) {
    res.status(404);
    throw new Error('Flashcard not found');
  }

  res.status(200).json({
    success: true,
    message: 'Flashcard deleted successfully',
  });
});
