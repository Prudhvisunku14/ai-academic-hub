// [ignoring loop detection]
import Resource, { RESOURCE_CATEGORIES } from '../../database/resource.model.js';
import { debugLog } from '../utils/debugLog.js';

const MAX_RESOURCES_FOR_AI = 12;
const MAX_RESULTS = 3;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeText = (value) => String(value || '').trim().toLowerCase();

const extractKeywords = (query) => {
  const stopWords = new Set([
    'i', 'me', 'my', 'want', 'need', 'to', 'the', 'a', 'an', 'and', 'or', 'for', 'of', 'on', 'in', 'with', 'is', 'are', 'be', 'quickly', 'revise', 'learn', 'study', 'about', 'help',
  ]);

  return [...new Set(
    normalizeText(query)
      .split(/[^a-z0-9+#.]+/i)
      .map((word) => word.trim())
      .filter((word) => word.length > 1 && !stopWords.has(word)),
  )].slice(0, 8);
};

const detectCategoryHints = (query) => {
  const normalizedQuery = normalizeText(query);
  return RESOURCE_CATEGORIES.filter((category) => normalizedQuery.includes(category.toLowerCase()));
};

const buildMongoFilter = (query) => {
  const keywords = extractKeywords(query);
  const categoryHints = detectCategoryHints(query);
  const orConditions = [];

  if (keywords.length > 0) {
    const keywordPattern = keywords.map(escapeRegex).join('|');
    orConditions.push({ title: { $regex: keywordPattern, $options: 'i' } });
    orConditions.push({ description: { $regex: keywordPattern, $options: 'i' } });
    orConditions.push({ tags: { $in: keywords.map((keyword) => new RegExp(`^${escapeRegex(keyword)}`, 'i')) } });
    orConditions.push({ extractedText: { $regex: keywordPattern, $options: 'i' } });
  }

  if (categoryHints.length > 0) {
    orConditions.push({ category: { $in: categoryHints } });
  }

  return orConditions.length > 0 ? { $or: orConditions } : {};
};

const scoreResource = (resource, query) => {
  const normalizedQuery = normalizeText(query);
  const keywords = extractKeywords(query);
  const haystack = normalizeText([
    resource.title,
    resource.description,
    resource.category,
    ...(resource.tags || []),
    resource.extractedText || '',
  ].join(' '));

  let score = 0;

  for (const keyword of keywords) {
    if (normalizeText(resource.title).includes(keyword)) score += 5;
    if ((resource.tags || []).some((tag) => normalizeText(tag).includes(keyword))) score += 4;
    if (normalizeText(resource.category).includes(keyword)) score += 3;
    if (normalizeText(resource.description).includes(keyword)) score += 2;
    if (haystack.includes(keyword)) score += 1;
  }

  if (normalizedQuery.includes(normalizeText(resource.category))) score += 2;
  return score;
};

const serializeResource = (resource) => ({
  id: String(resource._id),
  title: resource.title,
  url: resource.link,
  category: resource.category,
  description: resource.description,
  tags: resource.tags || [],
});

/**
 * Retrieval-only search implementation. Bypasses Gemini completely.
 */
export const findRelevantResourcesWithAI = async (query) => {
  const startTime = Date.now();
  const mongoFilter = buildMongoFilter(query);
  const keywords = extractKeywords(query);

  // #region agent log
  debugLog({
    location: 'aiResourceSearch.service.js:findRelevantResourcesWithAI:keywords',
    message: 'Mongo filter built',
    hypothesisId: 'D',
    data: {
      keywords,
      filterOrCount: mongoFilter.$or?.length ?? 0,
      emptyFilter: Object.keys(mongoFilter).length === 0,
    },
    runId: 'pre-fix',
  });
  // #endregion

  let resources = await Resource.find(mongoFilter).sort({ createdAt: -1 }).limit(MAX_RESOURCES_FOR_AI * 2);
  let usedBroadFallback = false;

  if (!resources.length) {
    usedBroadFallback = true;
    resources = await Resource.find().sort({ createdAt: -1 }).limit(MAX_RESOURCES_FOR_AI * 2);
  }

  const scoredResources = resources
    .map((resource) => ({ resource, score: scoreResource(resource, query) }))
    .sort((a, b) => b.score - a.score);

  // #region agent log
  debugLog({
    location: 'aiResourceSearch.service.js:findRelevantResourcesWithAI:scored',
    message: 'Resources fetched and scored',
    hypothesisId: 'D',
    data: {
      mongoMatchCount: resources.length,
      usedBroadFallback,
      topScores: scoredResources.slice(0, 3).map(({ resource, score }) => ({
        id: String(resource._id),
        title: resource.title,
        score,
      })),
    },
    runId: 'pre-fix',
  });
  // #endregion

  const rankedResources = scoredResources
    .slice(0, MAX_RESOURCES_FOR_AI)
    .map(({ resource }) => serializeResource(resource));

  const duration = Date.now() - startTime;
  console.log(`[RETRIEVAL ENGINE - SEARCH] Query: "${query}"`);
  console.log(`[RETRIEVAL ENGINE - SEARCH] Matched resources count: ${rankedResources.length}`);
  console.log(`[RETRIEVAL ENGINE - SEARCH] Execution time: ${duration}ms`);

  if (!rankedResources.length) {
    return {
      query_intent: 'No matching saved resources found',
      results: [],
      inspected_count: 0,
    };
  }

  return {
    query_intent: `Matched resources for "${query}"`,
    source: 'mongodb_fallback',
    fallback: true,
    results: rankedResources.slice(0, MAX_RESULTS).map((r) => ({
      title: r.title,
      url: r.url,
      reason: `Matched "${query}" based on titles, tags, content, and categories in your library.`,
    })),
    inspected_count: rankedResources.length,
  };
};
