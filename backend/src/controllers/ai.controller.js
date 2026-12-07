import { body, validationResult } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import { findRelevantResourcesWithAI } from '../services/aiResourceSearch.service.js';
import { summarizeWithContext } from '../services/aiSummarize.service.js';

export const aiSearchValidation = [
  body('query').trim().notEmpty().withMessage('Query is required').isLength({ min: 3, max: 300 }).withMessage('Query must be between 3 and 300 characters'),
];

const validate = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array().map((item) => item.msg).join(', '));
  }
};

export const searchResourcesWithAI = asyncHandler(async (req, res) => {
  validate(req, res);
  const result = await findRelevantResourcesWithAI(req.user.id, req.body.query);
  res.status(200).json({ success: true, data: result });
});

export const summarizeResources = asyncHandler(async (req, res) => {
  validate(req, res);
  const result = await summarizeWithContext(req.user.id, req.body.query);
  res.status(200).json({ success: true, data: result });
});
