import { GoogleGenAI } from '@google/genai';
import Resource from '../../database/resource.model.js';
import { env } from '../config/env.js';

// ─── Tunables ────────────────────────────────────────────────────────────────
const MAX_CANDIDATE_RESOURCES = 20; // how many to pull from MongoDB
const MAX_CONTEXT_RESOURCES = 8;    // how many to send to LLM
const MIN_RELEVANCE_SCORE = 1;      // discard zero-score resources

// ─── Helpers ──────────────────────────────────────────────────────────────────
const normalizeText = (v) => String(v || '').trim().toLowerCase();

const escapeRegex = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const STOP_WORDS = new Set([
  'i', 'me', 'my', 'mine', 'want', 'need', 'to', 'the', 'a', 'an', 'and',
  'or', 'for', 'of', 'on', 'in', 'with', 'is', 'are', 'be', 'do', 'give',
  'show', 'tell', 'please', 'quickly', 'revise', 'learn', 'study', 'about',
  'help', 'explain', 'summarize', 'summary', 'notes', 'resources', 'all',
  'get', 'find', 'list', 'make', 'what', 'how', 'why', 'when', 'where',
]);

/**
 * Extract meaningful keywords from the user's natural-language query.
 */
const extractKeywords = (query) =>
  [...new Set(
    normalizeText(query)
      .split(/[^a-z0-9+#.]+/i)
      .map((w) => w.trim())
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w)),
  )].slice(0, 10);

/**
 * Build a MongoDB $or filter from the extracted keywords.
 */
const buildMongoFilter = (keywords) => {
  if (!keywords.length) return {};
  const pattern = keywords.map(escapeRegex).join('|');
  const re = { $regex: pattern, $options: 'i' };
  return {
    $or: [
      { title: re },
      { description: re },
      { extractedText: re },
      { uiCategory: re },
      { tags: { $in: keywords.map((k) => new RegExp(`^${escapeRegex(k)}`, 'i')) } },
    ],
  };
};

/**
 * Score a resource against the query keywords for re-ranking.
 * Higher weight for title/tags, lower for body text.
 */
const scoreResource = (resource, keywords, normalizedQuery) => {
  let score = 0;
  const titleNorm = normalizeText(resource.title);
  const descNorm  = normalizeText(resource.description);
  const textNorm  = normalizeText(resource.extractedText || '');
  const catNorm   = normalizeText(resource.uiCategory || resource.category);
  const tagNorms  = (resource.tags || []).map(normalizeText);

  for (const kw of keywords) {
    if (titleNorm.includes(kw))                             score += 8;
    if (tagNorms.some((t) => t.includes(kw)))              score += 6;
    if (catNorm.includes(kw))                               score += 4;
    if (descNorm.includes(kw))                              score += 3;
    if (textNorm.includes(kw))                              score += 2;
  }
  // bonus: exact phrase in title
  if (titleNorm.includes(normalizedQuery))                  score += 10;
  return score;
};

/**
 * Build a compact text snippet for LLM context.
 * We cap extractedText to avoid blowing token budget.
 */
const buildResourceContext = (resource, index) => {
  const extracted = resource.extractedText
    ? resource.extractedText.slice(0, 600).trim()
    : '';

  return [
    `[${index + 1}] Title: ${resource.title}`,
    `    Category: ${resource.uiCategory || resource.category}`,
    `    Tags: ${(resource.tags || []).join(', ') || 'none'}`,
    `    Description: ${resource.description || 'N/A'}`,
    extracted ? `    Extracted Text / Notes (excerpt): ${extracted}` : '',
    `    URL: ${resource.link}`,
  ].filter(Boolean).join('\n');
};

// ─── System Prompt ────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are an AI Study Assistant embedded in an Academic Resource Hub.
You MUST behave like a knowledgeable, friendly teacher — not a search engine.
Your ONLY data source is the list of resources provided. Never fabricate URLs or facts.

When the user asks to "Explain X" or "Summarize X", treat X as a specific resource or topic
and generate a REAL, detailed educational explanation — NOT just a list of titles.

Always produce exactly this JSON structure (pure JSON, no markdown fences):
{
  "intent": "one-sentence interpretation of what the user asked",
  "found": true or false,
  "noResourcesMessage": "helpful message if found=false, else null",
  "summaryPoints": [
    "Clear explanation point 1 (5-10 student-friendly sentences or bullets)",
    "Point 2..."
  ],
  "keyConcepts": [
    { "term": "Concept Name", "explanation": "What it means in simple terms" }
  ],
  "importantNotes": [
    "Insight, example, or use-case 1",
    "Insight 2..."
  ],
  "actionItems": ["Practical next step 1", "Step 2..."],
  "usedSourceIds": [1, 2, ...]
}

RULES:
- found=false ONLY when truly no resources relate to the query.
- summaryPoints: 5-10 bullets/paragraphs. Be thorough. Explain the concept, not just the title.
- keyConcepts: 3-7 items with term + clear explanation. Very important.
- importantNotes: 2-5 insights, real-world examples, or practical use-cases.
- actionItems: 2-5 concrete study actions the student should do next.
- usedSourceIds: 1-based indices from the provided list that you actually used.
- DO NOT just repeat metadata. GENERATE a real explanation.
- Use the description, tags, extractedText, and category to infer and explain the topic.
- Even if content is sparse, use what you have to teach the topic intelligently.
- Tone: simple, educational, clear for students.`;

const buildUserPrompt = (query, contextBlocks) =>
  `The user has asked: "${query}"

You are given the following resources from the user's personal library:

${contextBlocks.join('\n\n')}

Each resource may include: title, description, tags, category, extracted content or notes.

Generate a thorough, teacher-like educational response strictly from these resources.
Respond with JSON only — no markdown, no code fences.`;

// ─── JSON parser (strips any markdown fences Gemini might add) ─────────────
const parseJson = (raw) => {
  const candidate = String(raw || '').trim().match(/\{[\s\S]*\}/)?.[0];
  if (!candidate) throw new Error('AI response was not valid JSON');
  return JSON.parse(candidate);
};

// ─── Main export ──────────────────────────────────────────────────────────────
export const summarizeWithContext = async (query) => {
  const keywords      = extractKeywords(query);
  const normalizedQ   = normalizeText(query);
  const mongoFilter   = buildMongoFilter(keywords);

  // 1. Retrieve candidate resources from MongoDB
  let candidates = await Resource.find(mongoFilter)
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATE_RESOURCES);

  // 2. If nothing matched the filter, skip — do NOT fall back to all resources
  const scored = candidates
    .map((r) => ({ resource: r, score: scoreResource(r, keywords, normalizedQ) }))
    .filter(({ score }) => score >= MIN_RELEVANCE_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CONTEXT_RESOURCES);

  // 3. No relevant resources found at all
  if (!scored.length) {
    return {
      intent: `Search for "${query}"`,
      found: false,
      noResourcesMessage:
        `No saved resources matched your query about "${query}". ` +
        `Try adding relevant resources first, or ask about a different topic from your library.`,
      summaryPoints: [],
      keyConcepts: [],
      importantNotes: [],
      actionItems: [],
      sources: [],
    };
  }

  const contextResources = scored.map(({ resource }) => resource);
  const contextBlocks    = contextResources.map(buildResourceContext);

  // 4. Serialize source metadata for response
  const sourceMeta = contextResources.map((r, i) => ({
    id: i + 1,
    title: r.title,
    url: r.link,
    category: r.uiCategory || r.category,
    tags: r.tags || [],
  }));

  // 5. Call Gemini for structured summarization
  if (!env.geminiApiKey) {
    // Graceful keyword-only fallback (no Gemini key)
    return {
      intent: `Search for "${query}"`,
      found: true,
      noResourcesMessage: null,
      summaryPoints: contextResources.slice(0, 5).map((r) => `📖 ${r.title}: ${r.description || r.category}`),
      keyConcepts: [...new Set(contextResources.flatMap((r) => r.tags || []))]
        .slice(0, 6)
        .map((tag) => ({ term: tag, explanation: `A topic covered in your saved resources.` })),
      importantNotes: ['Add a Gemini API key to your backend .env to unlock full AI explanations.'],
      actionItems: ['Review the matched resources below', 'Configure GEMINI_API_KEY for detailed summaries'],
      sources: sourceMeta,
    };
  }

  try {
    const ai       = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const model    = env.geminiModel || 'gemini-2.0-flash';

    const response = await ai.models.generateContent({
      model,
      contents: buildUserPrompt(query, contextBlocks),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        maxOutputTokens: 1200,
        temperature: 0.4,
      },
    });

    const parsed = parseJson(response.text);

    // Map usedSourceIds back to actual source metadata
    const usedIds = Array.isArray(parsed.usedSourceIds) ? parsed.usedSourceIds : [];
    const sources = usedIds
      .map((id) => sourceMeta.find((s) => s.id === id))
      .filter(Boolean);

    // If AI said found=false, trust it
    if (parsed.found === false) {
      return {
        intent: String(parsed.intent || query),
        found: false,
        noResourcesMessage: String(parsed.noResourcesMessage || 'No relevant resources found.'),
        summaryPoints: [],
        keyConcepts: [],
        importantNotes: [],
        actionItems: [],
        sources: [],
      };
    }

    // Normalise keyConcepts — Gemini might return strings or {term, explanation} objects
    const normalizeKeyConcepts = (arr) => {
      if (!Array.isArray(arr)) return [];
      return arr.map((item) => {
        if (typeof item === 'string') return { term: item, explanation: '' };
        return { term: String(item.term || ''), explanation: String(item.explanation || '') };
      });
    };

    return {
      intent: String(parsed.intent || query),
      found: true,
      noResourcesMessage: null,
      summaryPoints: Array.isArray(parsed.summaryPoints) ? parsed.summaryPoints.map(String) : [],
      keyConcepts: normalizeKeyConcepts(parsed.keyConcepts),
      importantNotes: Array.isArray(parsed.importantNotes) ? parsed.importantNotes.map(String) : [],
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.map(String) : [],
      sources: sources.length ? sources : sourceMeta.slice(0, 3),
    };
  } catch (err) {
    console.warn('[AI Summarize] Gemini call failed, using keyword fallback:', err.message);
    return {
      intent: `Search for "${query}"`,
      found: true,
      noResourcesMessage: null,
      summaryPoints: contextResources.slice(0, 5).map((r) => `📖 ${r.title}: ${r.description || r.category}`),
      keyConcepts: [...new Set(contextResources.flatMap((r) => r.tags || []))]
        .slice(0, 6)
        .map((tag) => ({ term: tag, explanation: 'A key topic from your saved resources.' })),
      importantNotes: ['Ask a more specific question to get a full teacher-like AI explanation.'],
      actionItems: ['Review the matched resources below', 'Ensure your Gemini API key is configured'],
      sources: sourceMeta,
    };
  }
};
