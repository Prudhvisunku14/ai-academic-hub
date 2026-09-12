import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import Resource from '../../database/resource.model.js';
import User from '../../database/user.model.js';
import asyncHandler from '../utils/asyncHandler.js';
import { deleteFileFromSupabase } from '../services/supabaseStorage.service.js';
import { extractTextFromPdf } from '../services/pdfExtractor.service.js';
import { analyzeResourceWithAI } from '../services/aiTagging.service.js';
import {
  normalizeUrl,
  hashContent,
  findExactDuplicate,
  findSimilarResources,
} from '../services/duplicateDetection.service.js';

const formatResource = (resource) => {
  const r = resource.toObject ? resource.toObject() : resource;
  return {
    id: r._id,
    title: r.title,
    link: r.link,
    category: r.category,
    description: r.description,
    tags: r.tags,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    // Extended fields
    uiCategory: r.uiCategory,
    fileUrl: r.fileUrl,
    fileName: r.fileName,
    fileSize: r.fileSize,
    thumbnail: r.thumbnail,
    platform: r.platform,
    resourceType: r.resourceType,
    extractedText: r.extractedText,
    aiSummary: r.aiSummary,
    // Status tracking
    status: r.status || 'Saved',
    progressPercentage: r.progressPercentage || 0,
    startedAt: r.startedAt,
    completedAt: r.completedAt,
    lastReviewedAt: r.lastReviewedAt,
    // AI tagging
    aiSubject: r.aiSubject || '',
    aiTopics: r.aiTopics || [],
    aiDifficulty: r.aiDifficulty || '',
    aiContentType: r.aiContentType || '',
    aiTagsGenerated: r.aiTagsGenerated || false,
  };
};

export const createResource = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array().map((item) => item.msg).join(', '));
  }

  const payload = {
    ...req.body,
    tags: Array.isArray(req.body.tags)
      ? req.body.tags
      : String(req.body.tags || '')
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
  };

  // ── 1. PDF Text Extraction ────────────────────────────────
  const isPdf =
    payload.fileData ||
    (payload.link && payload.link.toLowerCase().endsWith('.pdf')) ||
    (payload.fileUrl && payload.fileUrl.toLowerCase().endsWith('.pdf')) ||
    ['PDF Notes', 'Research Papers (PDF)', 'Notes'].includes(payload.uiCategory || payload.category);

  if (isPdf) {
    console.log(`[PDF Process] PDF found: resource "${payload.title}"`);
    const source = payload.fileData || payload.fileUrl || payload.link;
    if (source) {
      const extractResult = await extractTextFromPdf(source);
      if (extractResult.success) {
        payload.extractedText = extractResult.text;
        console.log(`[PDF Process] Text extracted: ${extractResult.text.length} chars`);
      } else {
        console.warn(`[PDF Process] Extraction failed: ${extractResult.error}`);
      }
    }
  }

  // ── 2. Compute normalized URL and content hash ─────────────
  const normalizedUrlVal = normalizeUrl(payload.link || payload.fileUrl || '');
  const contentForHash = payload.extractedText || payload.fileData || '';
  const contentHashVal = contentForHash ? hashContent(contentForHash) : '';

  payload.normalizedUrl = normalizedUrlVal;
  payload.contentHash = contentHashVal;

  // ── 3. Create the resource ────────────────────────────────
  const resource = await Resource.create(payload);

  // ── 4. Async AI auto-tagging (non-blocking) ───────────────
  setImmediate(async () => {
    try {
      const analysis = await analyzeResourceWithAI({
        title: resource.title,
        description: resource.description,
        tags: resource.tags,
        extractedText: resource.extractedText,
        category: resource.category,
        uiCategory: resource.uiCategory,
      });

      // Merge AI-generated tags with existing tags (deduplicate)
      const mergedTags = [...new Set([...(resource.tags || []), ...(analysis.tags || [])])];

      await Resource.findByIdAndUpdate(resource._id, {
        aiSubject: analysis.subject,
        aiTopics: analysis.topics,
        aiDifficulty: analysis.difficulty,
        aiContentType: analysis.contentType,
        aiTagsGenerated: true,
        tags: mergedTags,
      });

      console.log(`[AI Tagging] Resource "${resource.title}" tagged: ${analysis.subject} / ${analysis.difficulty}`);
    } catch (err) {
      console.error(`[AI Tagging] Auto-tagging failed for "${resource.title}":`, err.message);
    }
  });

  res.status(201).json({
    success: true,
    data: formatResource(resource),
    message: 'Resource added successfully',
  });
});

export const getResources = asyncHandler(async (_req, res) => {
  const resources = await Resource.find().sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: resources.length,
    data: resources.map(formatResource),
  });
});

export const getResourceById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const resource = await Resource.findById(req.params.id);
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  res.status(200).json({
    success: true,
    data: formatResource(resource),
  });
});

export const searchResources = asyncHandler(async (req, res) => {
  const query = String(req.query.q || '').trim();

  if (!query) {
    res.status(400);
    throw new Error('Search query is required');
  }

  const resources = await Resource.find(
    { $text: { $search: query } },
    { score: { $meta: 'textScore' } },
  ).sort({ score: { $meta: 'textScore' }, createdAt: -1 });

  res.status(200).json({
    success: true,
    count: resources.length,
    data: resources.map(formatResource),
  });
});

export const updateResource = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array().map((item) => item.msg).join(', '));
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const payload = {
    ...req.body,
    tags: Array.isArray(req.body.tags)
      ? req.body.tags
      : String(req.body.tags || '')
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
  };

  const isPdf =
    payload.fileData ||
    (payload.link && payload.link.toLowerCase().endsWith('.pdf')) ||
    (payload.fileUrl && payload.fileUrl.toLowerCase().endsWith('.pdf')) ||
    ['PDF Notes', 'Research Papers (PDF)', 'Notes'].includes(payload.uiCategory || payload.category);

  if (isPdf) {
    const existing = await Resource.findById(req.params.id);
    const hasNewFile = payload.fileData || (payload.fileUrl && payload.fileUrl !== existing?.fileUrl);
    const needsExtraction = !existing?.extractedText || hasNewFile;

    if (needsExtraction) {
      const source = payload.fileData || payload.fileUrl || payload.link;
      if (source) {
        const extractResult = await extractTextFromPdf(source);
        if (extractResult.success) {
          payload.extractedText = extractResult.text;
        }
      }
    }
  }

  const resource = await Resource.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true,
  });

  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  res.status(200).json({
    success: true,
    data: formatResource(resource),
    message: 'Resource updated successfully',
  });
});

export const deleteResource = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const resource = await Resource.findByIdAndDelete(req.params.id);
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  if (resource.fileId || resource.fileUrl) {
    await deleteFileFromSupabase(resource.fileId, resource.fileUrl);
  }

  res.status(200).json({
    success: true,
    message: 'Resource deleted successfully',
  });
});

// PATCH /api/resources/:id/status
export const updateResourceStatus = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const { status, progressPercentage } = req.body;
  const validStatuses = ['Saved', 'In Progress', 'Completed', 'Review Later'];

  if (status && !validStatuses.includes(status)) {
    res.status(400);
    throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
  }

  const update = {};
  if (status) update.status = status;
  if (typeof progressPercentage === 'number') {
    update.progressPercentage = Math.min(Math.max(progressPercentage, 0), 100);
  }

  // Auto-set timestamps
  const now = new Date();
  if (status === 'In Progress' || (progressPercentage > 0 && progressPercentage < 100)) {
    update.startedAt = now;
    update.lastReviewedAt = now;
  }
  if (status === 'Completed' || progressPercentage === 100) {
    update.completedAt = now;
    update.progressPercentage = 100;
    update.status = 'Completed';
  }
  if (status === 'Review Later') {
    update.lastReviewedAt = now;
  }

  const resource = await Resource.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  });

  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  res.status(200).json({
    success: true,
    data: formatResource(resource),
    message: 'Status updated successfully',
  });
});

// POST /api/resources/:id/analyze
export const analyzeResource = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const resource = await Resource.findById(req.params.id);
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  const analysis = await analyzeResourceWithAI({
    title: resource.title,
    description: resource.description,
    tags: resource.tags,
    extractedText: resource.extractedText,
    category: resource.category,
    uiCategory: resource.uiCategory,
  });

  const mergedTags = [...new Set([...(resource.tags || []), ...(analysis.tags || [])])];

  const updated = await Resource.findByIdAndUpdate(
    resource._id,
    {
      aiSubject: analysis.subject,
      aiTopics: analysis.topics,
      aiDifficulty: analysis.difficulty,
      aiContentType: analysis.contentType,
      aiTagsGenerated: true,
      tags: mergedTags,
    },
    { new: true },
  );

  res.status(200).json({
    success: true,
    data: {
      analysis,
      resource: formatResource(updated),
    },
    message: 'Resource analyzed successfully',
  });
});

// POST /api/resources/check-duplicate
export const checkDuplicate = asyncHandler(async (req, res) => {
  const { url, contentHash, title, tags } = req.body;

  if (!url && !contentHash && !title) {
    res.status(400);
    throw new Error('Provide url, contentHash, or title to check for duplicates');
  }

  // Layer 1: exact match
  const exactMatch = await findExactDuplicate(url, contentHash);
  if (exactMatch) {
    return res.status(200).json({
      success: true,
      isDuplicate: true,
      isExact: true,
      data: {
        existing: {
          id: exactMatch._id,
          title: exactMatch.title,
          link: exactMatch.link,
          category: exactMatch.uiCategory || exactMatch.category,
        },
        similar: [],
      },
      message: 'Exact duplicate found',
    });
  }

  // Layer 2: near-duplicate
  const similar = await findSimilarResources(title || '', tags || []);

  res.status(200).json({
    success: true,
    isDuplicate: false,
    isExact: false,
    data: {
      existing: null,
      similar: similar.map((s) => ({
        id: s.resource._id,
        title: s.resource.title,
        link: s.resource.link,
        category: s.resource.uiCategory || s.resource.category,
        similarity: s.similarity,
      })),
    },
    message: similar.length > 0 ? `${similar.length} similar resource(s) found` : 'No duplicates found',
  });
});

// GET /api/resources/:id/similar
export const getSimilarResources = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400);
    throw new Error('Invalid resource id');
  }

  const resource = await Resource.findById(req.params.id);
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }

  const similar = await findSimilarResources(
    resource.title,
    resource.tags || [],
    req.params.id,
    55,
  );

  res.status(200).json({
    success: true,
    data: similar.map((s) => ({
      id: s.resource._id,
      title: s.resource.title,
      link: s.resource.link,
      category: s.resource.uiCategory || s.resource.category,
      similarity: s.similarity,
    })),
  });
});

export const getProfile = asyncHandler(async (_req, res) => {
  let user = await User.findOne();
  if (!user) {
    return res.status(200).json({
      success: true,
      data: {
        isProfileComplete: false,
        username: '',
        fullName: '',
        email: '',
        fieldOfStudy: 'Computer Science',
        college: '',
        academicYear: '3rd Year',
        interests: [],
        favoritePlatforms: [],
      },
    });
  }

  res.status(200).json({
    success: true,
    data: user,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const {
    username,
    fullName,
    email,
    fieldOfStudy,
    college,
    academicYear,
    interests,
    favoritePlatforms,
  } = req.body;

  if (!username || !fullName) {
    res.status(400);
    throw new Error('Username and Full Name are required.');
  }

  const existingWithUsername = await User.findOne({ username: username.toLowerCase() });
  let user = await User.findOne();

  if (user) {
    if (existingWithUsername && String(existingWithUsername._id) !== String(user._id)) {
      res.status(400);
      throw new Error('Username is already taken');
    }

    user.username = username.toLowerCase();
    user.fullName = fullName;
    user.email = email || user.email;
    user.fieldOfStudy = fieldOfStudy || user.fieldOfStudy;
    user.college = college || user.college;
    user.academicYear = academicYear || user.academicYear;
    user.interests = interests || user.interests;
    user.favoritePlatforms = favoritePlatforms || user.favoritePlatforms;
    user.isProfileComplete = true;
    await user.save();
  } else {
    if (existingWithUsername) {
      res.status(400);
      throw new Error('Username is already taken');
    }

    user = await User.create({
      username: username.toLowerCase(),
      fullName,
      email,
      fieldOfStudy,
      college,
      academicYear,
      interests,
      favoritePlatforms,
      isProfileComplete: true,
    });
  }

  res.status(200).json({
    success: true,
    data: user,
    message: 'Profile updated successfully',
  });
});
