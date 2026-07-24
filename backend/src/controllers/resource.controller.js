import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import Resource from '../../database/resource.model.js';
import asyncHandler from '../utils/asyncHandler.js';
import { deleteFileFromSupabase } from '../services/supabaseStorage.service.js';
import { extractTextFromPdf } from '../services/pdfExtractor.service.js';

const formatResource = (resource) => ({
  id: resource._id,
  title: resource.title,
  link: resource.link,
  category: resource.category,
  description: resource.description,
  tags: resource.tags,
  createdAt: resource.createdAt,
});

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

  // PDF Text Extraction during creation
  const isPdf = payload.fileData ||
    (payload.link && payload.link.toLowerCase().endsWith('.pdf')) ||
    (payload.fileUrl && payload.fileUrl.toLowerCase().endsWith('.pdf')) ||
    ['PDF Notes', 'Research Papers (PDF)', 'Notes'].includes(payload.uiCategory || payload.category);

  if (isPdf) {
    console.log(`[PDF Process] PDF found: resource "${payload.title}"`);
    const source = payload.fileData || payload.fileUrl || payload.link;
    if (source) {
      console.log(`[PDF Process] PDF downloading/reading source...`);
      const extractResult = await extractTextFromPdf(source);
      if (extractResult.success) {
        payload.extractedText = extractResult.text;
        console.log(`[PDF Process] Text extracted successfully: ${extractResult.text.length} characters (pages: ${extractResult.pages})`);
      } else {
        console.warn(`[PDF Process] Text extraction failed: ${extractResult.error || 'unknown error'}`);
      }
    }
  }

  const resource = await Resource.create(payload);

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

  // PDF Text Extraction during update
  const isPdf = payload.fileData ||
    (payload.link && payload.link.toLowerCase().endsWith('.pdf')) ||
    (payload.fileUrl && payload.fileUrl.toLowerCase().endsWith('.pdf')) ||
    ['PDF Notes', 'Research Papers (PDF)', 'Notes'].includes(payload.uiCategory || payload.category);

  if (isPdf) {
    const existing = await Resource.findById(req.params.id);
    const hasNewFile = payload.fileData || (payload.fileUrl && payload.fileUrl !== existing?.fileUrl);
    const needsExtraction = !existing?.extractedText || hasNewFile;

    if (needsExtraction) {
      console.log(`[PDF Process] PDF found: resource "${payload.title}" (update)`);
      const source = payload.fileData || payload.fileUrl || payload.link;
      if (source) {
        console.log(`[PDF Process] PDF downloading/reading source...`);
        const extractResult = await extractTextFromPdf(source);
        if (extractResult.success) {
          payload.extractedText = extractResult.text;
          console.log(`[PDF Process] Text extracted successfully: ${extractResult.text.length} characters (pages: ${extractResult.pages})`);
        } else {
          console.warn(`[PDF Process] Text extraction failed: ${extractResult.error || 'unknown error'}`);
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

  // Cleanup attached document from Supabase Storage and File collection
  if (resource.fileId || resource.fileUrl) {
    await deleteFileFromSupabase(resource.fileId, resource.fileUrl);
  }

  res.status(200).json({
    success: true,
    message: 'Resource deleted successfully',
  });
});
