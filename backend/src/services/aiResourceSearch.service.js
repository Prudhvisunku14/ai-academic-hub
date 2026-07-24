import { GoogleGenAI } from '@google/genai';
import Resource, { RESOURCE_CATEGORIES } from '../../database/resource.model.js';
import { env } from '../config/env.js';

const MAX_RESOURCES_FOR_AI = 12;
const MAX_RESULTS = 3;

const SYSTEM_PROMPT = `You are an AI assistant inside an Academic Resource Hub application.
Your job is to find the most relevant learning resources from a provided list based on the user query.
You must only use the provided resources and never create or hallucinate new links.
Select a maximum of 3 best matching resources ranked by relevance.
If nothing matches, return an empty result. Keep reasoning short.

The output must always be valid JSON with this exact shape:
{
  "query_intent": "short interpretation of what the user is asking",
  "results": [
    { "title": "resource title from provided list", "url": "resource url from provided list", "reason": "short why it matches" }
  ]
}`;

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

const buildUserPrompt = (query, resources) => `User query: ${query}

Available resources:
${JSON.stringify(resources, null, 2)}

Return valid JSON only with this exact shape:
{
  "query_intent": "short interpretation",
  "results": [
    {
      "title": "resource title from provided list",
      "url": "resource url from provided list",
      "reason": "short why it matches"
    }
  ]
}`;

const parseAiJson = (content) => {
  const trimmed = String(content || '').trim();
  const jsonCandidate = trimmed.match(/\{[\s\S]*\}/)?.[0];

  if (!jsonCandidate) {
    throw new Error('AI response was not valid JSON');
  }

  return JSON.parse(jsonCandidate);
};

const createGeminiClient = () => {
  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is missing. Add it to backend environment variables to enable AI search.');
  }

  return new GoogleGenAI({ apiKey: env.geminiApiKey });
};

export const findRelevantResourcesWithAI = async (query) => {
  const mongoFilter = buildMongoFilter(query);

  let resources = await Resource.find(mongoFilter).sort({ createdAt: -1 }).limit(MAX_RESOURCES_FOR_AI * 2);

  if (!resources.length) {
    resources = await Resource.find().sort({ createdAt: -1 }).limit(MAX_RESOURCES_FOR_AI * 2);
  }

  const rankedResources = resources
    .map((resource) => ({ resource, score: scoreResource(resource, query) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESOURCES_FOR_AI)
    .map(({ resource }) => serializeResource(resource));

  if (!rankedResources.length) {
    return {
      query_intent: 'No matching saved resources found',
      results: [],
      inspected_count: 0,
    };
  }

  try {
    // Use the new @google/genai SDK to call Gemini
    const ai = createGeminiClient();
    const modelName = env.geminiModel || 'gemini-2.0-flash';

    const response = await ai.models.generateContent({
      model: modelName,
      contents: buildUserPrompt(query, rankedResources),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        maxOutputTokens: 500,
      },
    });

    const responseText = response.text;
    const parsed = parseAiJson(responseText);
    const allowedResources = new Map(rankedResources.map((resource) => [`${resource.title}::${resource.url}`, resource]));

    const results = Array.isArray(parsed.results)
      ? parsed.results
          .filter((item) => allowedResources.has(`${item.title}::${item.url}`))
          .slice(0, MAX_RESULTS)
          .map((item) => ({
            title: item.title,
            url: item.url,
            reason: String(item.reason || '').trim() || 'Relevant to your query based on your saved resources.',
          }))
      : [];

    return {
      query_intent: String(parsed.query_intent || '').trim() || 'Looking for the most relevant saved learning resources.',
      results,
      inspected_count: rankedResources.length,
    };
  } catch (err) {
    console.warn('[AI Service] Gemini API call warning:', err.message);
    // Return ranked keyword fallback
    return {
      query_intent: `Smart match for "${query}" (Gemini API quota/limit active)`,
      results: rankedResources.slice(0, MAX_RESULTS).map((r) => ({
        title: r.title,
        url: r.url,
        reason: `Matched "${query}" based on titles, tags, and categories in your library.`,
      })),
      inspected_count: rankedResources.length,
    };
  }
};
