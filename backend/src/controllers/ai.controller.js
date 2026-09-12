import { body, validationResult } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import { findRelevantResourcesWithAI } from '../services/aiResourceSearch.service.js';
import { summarizeWithContext } from '../services/aiSummarize.service.js';
import { debugLog } from '../utils/debugLog.js';

export const aiSearchValidation = [
  body('query')
    .trim()
    .notEmpty()
    .withMessage('Query is required')
    .isLength({ min: 3, max: 300 })
    .withMessage('Query must be between 3 and 300 characters'),
];

export const searchResourcesWithAI = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array().map((item) => item.msg).join(', '));
  }

  const query = req.body.query;

  // #region agent log
  debugLog({
    location: 'ai.controller.js:searchResourcesWithAI:entry',
    message: 'AI search request received',
    hypothesisId: 'A',
    data: { queryLength: query?.length ?? 0 },
    runId: 'pre-fix',
  });
  // #endregion

  const result = await findRelevantResourcesWithAI(query);

  // #region agent log
  debugLog({
    location: 'ai.controller.js:searchResourcesWithAI:exit',
    message: 'AI search response ready',
    hypothesisId: 'B',
    data: {
      resultCount: result?.results?.length ?? 0,
      source: result?.source ?? 'unknown',
      hasQueryIntent: Boolean(result?.query_intent),
    },
    runId: 'pre-fix',
  });
  // #endregion

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const summarizeResources = asyncHandler(async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array().map((item) => item.msg).join(', '));
  }

  const result = await summarizeWithContext(req.body.query);

  res.status(200).json({
    success: true,
    data: result,
  });
});
