import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import Resource from '../../database/resource.model.js';
import Flashcard from '../../database/flashcard.model.js';
import { Quiz } from '../../database/quiz.model.js';
import User from '../../database/user.model.js';
import asyncHandler from '../utils/asyncHandler.js';
import { contentUrlFor, destroyFile, findOwnedFile } from '../services/files.service.js';
import { pickUserProfile } from '../utils/profile.js';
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
    fileId: r.fileId || null,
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
    aiTagSource: r.aiTagSource || '',
  };
};

const WRITABLE = ['title', 'link', 'category', 'description', 'uiCategory', 'fileName', 'fileSize', 'thumbnail',
  'platform', 'resourceType', 'isFavorite', 'isBookmarked', 'originalUrl', 'fileType', 'readingTime'];

const parseTags = (t) =>
  Array.isArray(t) ? t : String(t || '').split(',').map((x) => x.trim()).filter(Boolean);

/** Mass-assignment safe payload: only whitelisted fields; owner/file linkage are set server-side. */
const buildPayload = async (req, res) => {
  const payload = {};
  for (const k of WRITABLE) if (req.body[k] !== undefined) payload[k] = req.body[k];
  if (req.body.tags !== undefined) payload.tags = parseTags(req.body.tags);
  if (payload.thumbnail && (typeof payload.thumbnail !== 'string' || payload.thumbnail.length > 600_000 ||
    !/^(data:image\/(png|jpe?g|webp|gif);base64,|https?:\/\/)/i.test(payload.thumbnail))) {
    res.status(400);
    throw new Error('Invalid or oversized thumbnail');
  }
  if (req.body.fileId) {
    const file = await findOwnedFile(req.body.fileId, req.user.id);
    if (!file) {
      res.status(400);
      throw new Error('Attached file not found');
    }
    payload.fileId = file._id;
    payload.fileUrl = contentUrlFor(req, file._id);
    payload.link = payload.fileUrl;
    payload.fileName = file.fileName;
    payload.fileSize = file.fileSize;
    payload.extractedText = file.extractedText || '';
    payload.contentHash = file.sha256;
  } else if (req.body.fileId === null) {
    payload.fileId = null;
  }
  return payload;
};

const invalid = (res, msg) => {
  res.status(400);
  throw new Error(msg);
};
const checkValidation = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) invalid(res, errors.array().map((item) => item.msg).join(', '));
};
const checkId = (req, res, name = 'resource') => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) invalid(res, `Invalid ${name} id`);
};
const ownedResource = async (req, res) => {
  checkId(req, res);
  const resource = await Resource.findOne({ _id: req.params.id, owner: req.user.id });
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }
  return resource;
};

const tagInBackground = (resource) => {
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
      const mergedTags = [...new Set([...(resource.tags || []), ...(analysis.tags || [])])];
      await Resource.updateOne({ _id: resource._id, owner: resource.owner }, {
        aiSubject: analysis.subject,
        aiTopics: analysis.topics,
        aiDifficulty: analysis.difficulty,
        aiContentType: analysis.contentType,
        aiTagsGenerated: analysis.source === 'gemini',
        aiTagSource: analysis.source,
        tags: mergedTags,
      });
    } catch (err) {
      console.error(`[AI Tagging] failed for "${resource.title}":`, err.message);
    }
  });
};

export const createResource = asyncHandler(async (req, res) => {
  checkValidation(req, res);
  const payload = await buildPayload(req, res);
  payload.owner = req.user.id;
  payload.normalizedUrl = normalizeUrl(payload.link || '');
  if (!payload.contentHash && payload.extractedText) payload.contentHash = hashContent(payload.extractedText);

  const resource = await Resource.create(payload);
  tagInBackground(resource);

  res.status(201).json({ success: true, data: formatResource(resource), message: 'Resource added successfully' });
});

export const getResources = asyncHandler(async (req, res) => {
  const resources = await Resource.find({ owner: req.user.id }).select('-extractedText').sort({ createdAt: -1 });
  res.status(200).json({ success: true, count: resources.length, data: resources.map(formatResource) });
});

export const getResourceById = asyncHandler(async (req, res) => {
  const resource = await ownedResource(req, res);
  res.status(200).json({ success: true, data: formatResource(resource) });
});

export const searchResources = asyncHandler(async (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 200);
  if (!query) invalid(res, 'Search query is required');

  const resources = await Resource.find(
    { owner: req.user.id, $text: { $search: query } },
    { score: { $meta: 'textScore' } },
  ).select('-extractedText').sort({ score: { $meta: 'textScore' }, createdAt: -1 });

  res.status(200).json({ success: true, count: resources.length, data: resources.map(formatResource) });
});

export const updateResource = asyncHandler(async (req, res) => {
  checkValidation(req, res);
  const existing = await ownedResource(req, res);
  const payload = await buildPayload(req, res);

  // Swapping the attached file: remove the old file (storage + RAG index) after the update succeeds.
  const oldFileId = existing.fileId && String(existing.fileId) !== String(payload.fileId || '') && 'fileId' in payload
    ? existing.fileId
    : null;
  if (payload.fileId === null) {
    payload.fileUrl = '';
    payload.extractedText = '';
  }
  if (payload.link) payload.normalizedUrl = normalizeUrl(payload.link);

  const resource = await Resource.findOneAndUpdate({ _id: existing._id, owner: req.user.id }, payload, {
    new: true,
    runValidators: true,
  });

  if (oldFileId) {
    const old = await findOwnedFile(oldFileId, req.user.id);
    if (old) await destroyFile(old).catch((e) => console.warn(`[resource] old file cleanup failed: ${e.message}`));
  }

  res.status(200).json({ success: true, data: formatResource(resource), message: 'Resource updated successfully' });
});

export const deleteResource = asyncHandler(async (req, res) => {
  const resource = await ownedResource(req, res);
  const file = resource.fileId ? await findOwnedFile(resource.fileId, req.user.id) : null;

  await Resource.deleteOne({ _id: resource._id, owner: req.user.id });
  await Promise.all([
    Quiz.deleteMany({ resourceId: resource._id, owner: req.user.id }),
    Flashcard.deleteMany({ resourceId: resource._id, owner: req.user.id }),
  ]);
  if (file) await destroyFile(file).catch((e) => console.warn(`[resource] file cleanup failed: ${e.message}`));

  res.status(200).json({ success: true, message: 'Resource deleted successfully' });
});

// PATCH /api/resources/:id/status
export const updateResourceStatus = asyncHandler(async (req, res) => {
  checkId(req, res);
  const { status, progressPercentage } = req.body;
  const validStatuses = ['Saved', 'In Progress', 'Completed', 'Review Later'];

  if (status && !validStatuses.includes(status)) invalid(res, `Invalid status. Must be one of: ${validStatuses.join(', ')}`);

  const update = {};
  if (status) update.status = status;
  if (typeof progressPercentage === 'number') {
    update.progressPercentage = Math.min(Math.max(progressPercentage, 0), 100);
  }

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
  if (status === 'Review Later') update.lastReviewedAt = now;

  const resource = await Resource.findOneAndUpdate({ _id: req.params.id, owner: req.user.id }, update, {
    new: true,
    runValidators: true,
  });
  if (!resource) {
    res.status(404);
    throw new Error('Resource not found');
  }
  res.status(200).json({ success: true, data: formatResource(resource), message: 'Status updated successfully' });
});

// POST /api/resources/:id/analyze
export const analyzeResource = asyncHandler(async (req, res) => {
  const resource = await ownedResource(req, res);
  const analysis = await analyzeResourceWithAI({
    title: resource.title,
    description: resource.description,
    tags: resource.tags,
    extractedText: resource.extractedText,
    category: resource.category,
    uiCategory: resource.uiCategory,
  });
  const mergedTags = [...new Set([...(resource.tags || []), ...(analysis.tags || [])])];

  const updated = await Resource.findOneAndUpdate(
    { _id: resource._id, owner: req.user.id },
    {
      aiSubject: analysis.subject,
      aiTopics: analysis.topics,
      aiDifficulty: analysis.difficulty,
      aiContentType: analysis.contentType,
      aiTagsGenerated: analysis.source === 'gemini',
      aiTagSource: analysis.source,
      tags: mergedTags,
    },
    { new: true },
  );

  res.status(200).json({
    success: true,
    data: { analysis, resource: formatResource(updated) },
    message: analysis.source === 'gemini' ? 'Resource analyzed successfully' : 'Gemini unavailable: keyword-based tags were applied',
  });
});

// POST /api/resources/check-duplicate
export const checkDuplicate = asyncHandler(async (req, res) => {
  const { url, contentHash, title, tags } = req.body;
  if (!url && !contentHash && !title) invalid(res, 'Provide url, contentHash, or title to check for duplicates');

  const exactMatch = await findExactDuplicate(req.user.id, url, contentHash);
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

  const similar = await findSimilarResources(req.user.id, title || '', Array.isArray(tags) ? tags : []);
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
  const resource = await ownedResource(req, res);
  const similar = await findSimilarResources(req.user.id, resource.title, resource.tags || [], req.params.id, 55);
  res.status(200).json({
    success: true,
    data: similar.map((s) => ({
      id: s.resource._id,
      title: s.resource.title,
      link: s.resource.link,
      category: s.resource.uiCategory,
      similarity: s.similarity,
    })),
  });
});

const emptyProfile = {
  isProfileComplete: false, username: '', fullName: '', email: '', fieldOfStudy: 'Computer Science',
  college: '', academicYear: '3rd Year', interests: [], favoritePlatforms: [],
};

// GET /api/resources/profile — the signed-in user's own profile
export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  res.status(200).json({ success: true, data: user || emptyProfile });
});

// POST /api/resources/profile
export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    res.status(404);
    throw new Error('Account not found');
  }
  const fields = pickUserProfile(req.body);
  if (fields.username && fields.username !== user.username) {
    if (await User.exists({ username: fields.username, _id: { $ne: user._id } })) {
      res.status(409);
      throw new Error('Username is already taken');
    }
  }
  if (fields.email && fields.email !== user.email && (await User.exists({ email: fields.email, _id: { $ne: user._id } }))) {
    res.status(409);
    throw new Error('Email is already registered');
  }
  if (!(fields.fullName || user.fullName)) invalid(res, 'Full Name is required.');

  Object.assign(user, fields, { isProfileComplete: true });
  await user.save();
  res.status(200).json({ success: true, data: user, message: 'Profile updated successfully' });
});
