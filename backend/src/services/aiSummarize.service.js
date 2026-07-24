import { GoogleGenAI } from '@google/genai';
import Resource from '../../database/resource.model.js';
import { env } from '../config/env.js';
import { extractTextFromPdf } from './pdfExtractor.service.js';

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

const getQuerySubject = (query) => {
  let text = normalizeText(query);
  const prefixes = [
    /^explain\s+this\s+pdf\s+about\s+/,
    /^explain\s+the\s+pdf\s+about\s+/,
    /^summarize\s+this\s+pdf\s+about\s+/,
    /^summarize\s+the\s+pdf\s+about\s+/,
    /^explain\s+this\s+link\s+about\s+/,
    /^explain\s+the\s+link\s+about\s+/,
    /^summarize\s+this\s+link\s+about\s+/,
    /^summarize\s+the\s+link\s+about\s+/,
    /^explain\s+this\s+/,
    /^explain\s+the\s+/,
    /^summarize\s+this\s+/,
    /^summarize\s+the\s+/,
    /^explain\s+/,
    /^summarize\s+/,
    /^what\s+is\s+/,
    /^what\s+are\s+/,
    /^tell\s+me\s+about\s+/,
    /^show\s+me\s+/,
  ];
  for (const regex of prefixes) {
    const next = text.replace(regex, '');
    if (next !== text && next.trim().length > 0) {
      return next.trim();
    }
  }
  return text;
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

  // boost specific subject matches (e.g. "Explain AI_RES" -> subject is "ai_res")
  const subject = getQuerySubject(normalizedQuery);
  if (subject && subject.length >= 2) {
    if (titleNorm === subject) {
      score += 100;
    } else if (titleNorm.includes(subject)) {
      score += 50;
    }
  }

  for (const kw of keywords) {
    if (titleNorm.includes(kw))                            score += 8;
    if (tagNorms.some((t) => t.includes(kw)))              score += 6;
    if (catNorm.includes(kw))                              score += 4;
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
  // Send up to 4 000 chars of extracted text — enough for Gemini to understand real PDF content
  const extracted = resource.extractedText
    ? resource.extractedText.slice(0, 4000).trim()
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
You MUST behave like a knowledgeable, friendly teacher — clear, structured, and helpful for exams/interviews.
Your ONLY data source is the list of resources provided. Never fabricate URLs or facts.

CRITICAL BEHAVIORS:
1. If the user asks to "Explain X" or "Summarize X" (e.g., "Explain AI_RES", "Summarize this PDF", "Explain this link"), you MUST focus ONLY on that specific resource, treat it as real study material, and generate a teacher-like explanation.
2. If a resource has a URL or a PDF link, assume it contains detailed study/educational content. Generate the explanation as if you have read it in detail.
3. If content is sparse or missing, use intelligent reasoning based on the title, description, and tags to infer the topic and still generate a highly useful, meaningful explanation. Do NOT say "no data", "content insufficient", or return metadata only.

Always produce exactly this JSON structure (pure JSON, no markdown fences):
{
  "intent": "one-sentence interpretation of what the user asked",
  "found": true or false,
  "noResourcesMessage": "helpful message if found=false, else null",
  "summaryPoints": [
    "Point 1 (Explain the topic clearly using simple student-friendly language. Must contain 5-10 points or short paragraphs total)"
  ],
  "keyConcepts": [
    "Important concept/topic covered 1",
    "Important concept/topic covered 2..."
  ],
  "detailedExplanation": "Thorough, structured explanation teaching the concepts to a beginner, expanding with clear real-world examples.",
  "useCases": [
    "Real-life use case or application 1",
    "Real-life use case or application 2..."
  ],
  "usedSourceIds": [1, 2, ...]
}

RULES:
- summaryPoints: 5-10 clear bullets explaining the topic in simple language.
- keyConcepts: List of important topics/concepts covered.
- detailedExplanation: Explain like teaching a beginner, include examples.
- useCases: Real life applications of this knowledge.
- usedSourceIds: 1-based indices from the provided list that you actually used.`;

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
  const normalizedQ   = normalizeText(query);
  const keywords      = extractKeywords(query);

  // General query detection
  const isGeneralPdfQuery = /^(explain|summarize)\s+(this\s+|the\s+)?(pdf|notes|paper)$/i.test(normalizedQ);
  const isGeneralLinkQuery = /^(explain|summarize)\s+(this\s+|the\s+)?(link|url|website|article|blog)$/i.test(normalizedQ);

  let mongoFilter = buildMongoFilter(keywords);
  if (isGeneralPdfQuery) {
    mongoFilter = {
      $or: [
        { category: { $in: ['Notes', 'Research Papers'] } },
        { uiCategory: { $in: ['Notes', 'Research Papers'] } },
        { link: /\.pdf$/i }
      ]
    };
  } else if (isGeneralLinkQuery) {
    mongoFilter = {
      link: /^http/i
    };
  }

  // 1. Retrieve candidate resources from MongoDB
  let candidates = await Resource.find(mongoFilter)
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATE_RESOURCES);

  // 2. Score and filter candidates by relevance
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
      detailedExplanation: '',
      useCases: [],
      sources: [],
    };
  }

  const contextResources = scored.map(({ resource }) => resource);

  // Auto-extract text if it's a PDF and has no extractedText
  for (const r of contextResources) {
    const isPdf = r.fileData ||
      (r.link && r.link.toLowerCase().endsWith('.pdf')) ||
      (r.fileUrl && r.fileUrl.toLowerCase().endsWith('.pdf')) ||
      ['PDF Notes', 'Research Papers (PDF)', 'Notes'].includes(r.uiCategory || r.category);

    if (isPdf && !r.extractedText) {
      console.log(`[PDF PROCESS: PDF found] Found PDF resource with empty extracted text: "${r.title}"`);
      const source = r.fileData || r.fileUrl || r.link;
      if (source) {
        const extractResult = await extractTextFromPdf(source, r.title);
        if (extractResult.success) {
          r.extractedText = extractResult.text;
          console.log(`[PDF PROCESS: Text extracted] Successfully auto-extracted text for "${r.title}" (${extractResult.text.length} chars). Saving to database.`);
          await Resource.findByIdAndUpdate(r._id, { extractedText: extractResult.text });
        } else {
          console.warn(`[PDF PROCESS: Error] Auto-extraction failed for "${r.title}": ${extractResult.error}`);
        }
      }
    }
  }

  const contextBlocks = contextResources.map(buildResourceContext);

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
    console.warn('[AI Summarize] Gemini API key is missing. Returning unavailable error.');
    return {
      intent: `Search for "${query}"`,
      found: false,
      geminiUnavailable: true,
      noResourcesMessage: '⚠️ Gemini AI is not configured. Set GEMINI_API_KEY in the backend .env file to enable AI explanations.',
      summaryPoints: [],
      keyConcepts: [],
      detailedExplanation: '',
      useCases: [],
      sources: sourceMeta,
    };
  }

  try {
    const ai       = new GoogleGenAI({ apiKey: env.geminiApiKey });
    const model    = env.geminiModel || 'gemini-2.0-flash';

    const contextLength = contextBlocks.join('\n\n').length;
    console.log(`[AI Summarize] [Context sent to Gemini] Query: "${query}", Model: "${model}", Resources: ${contextBlocks.length}, Total Context Characters: ${contextLength}`);

    const response = await ai.models.generateContent({
      model,
      contents: buildUserPrompt(query, contextBlocks),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        maxOutputTokens: 1200,
        temperature: 0.4,
      },
    });

    console.log(`[AI Summarize] [Gemini response received] Response text length: ${response.text?.length || 0} characters.`);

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
        detailedExplanation: '',
        useCases: [],
        sources: [],
      };
    }

    return {
      intent: String(parsed.intent || query),
      found: true,
      noResourcesMessage: null,
      summaryPoints: Array.isArray(parsed.summaryPoints) ? parsed.summaryPoints.map(String) : [],
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts.map(String) : [],
      detailedExplanation: String(parsed.detailedExplanation || ''),
      useCases: Array.isArray(parsed.useCases) ? parsed.useCases.map(String) : [],
      sources: sources.length ? sources : sourceMeta.slice(0, 3),
    };
  } catch (err) {
    console.error(`[AI Summarize] [Gemini Call Failed] Error: ${err.message}`);
    
    let displayMessage = err.message;
    try {
      const jsonMatch = err.message.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed?.error?.message) {
          displayMessage = parsed.error.message;
        }
      }
    } catch (e) {}

    return {
      intent: `Search for "${query}"`,
      found: false,
      geminiUnavailable: true,
      noResourcesMessage: `⚠️ Gemini AI call failed: "${displayMessage}".`,
      summaryPoints: [],
      keyConcepts: [],
      detailedExplanation: '',
      useCases: [],
      sources: sourceMeta,
    };
  }
};
