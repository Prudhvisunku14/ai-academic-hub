// [ignoring loop detection]
import Resource from '../../database/resource.model.js';

// ─── Text Normalization & Search Helpers ─────────────────────────────────────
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
 * Extract a text window around matched keywords for search snippet previews.
 */
const extractSnippet = (text, keywords) => {
  if (!text) return '';
  const textLower = text.toLowerCase();
  
  let bestIndex = -1;
  let matchedKeyword = '';
  
  for (const kw of keywords) {
    const idx = textLower.indexOf(kw.toLowerCase());
    if (idx !== -1 && (bestIndex === -1 || idx < bestIndex)) {
      bestIndex = idx;
      matchedKeyword = kw;
    }
  }
  
  if (bestIndex === -1) {
    // Default fallback to first 180 characters if no keyword matches directly
    return text.slice(0, 180).trim() + (text.length > 180 ? '...' : '');
  }
  
  // Extract context window: 80 chars before and 120 chars after matched term
  const start = Math.max(0, bestIndex - 80);
  const end = Math.min(text.length, bestIndex + 120);
  let snippet = text.slice(start, end);
  
  if (start > 0) snippet = '...' + snippet;
  if (end < text.length) snippet = snippet + '...';
  
  return snippet.trim();
};

/**
 * Highlight matched keywords in the snippet text.
 */
const highlightKeywords = (text, keywords) => {
  if (!text) return '';
  let highlighted = text;
  
  // Sort keywords by length descending to prevent overlapping match replacements
  const sortedKeywords = [...keywords].sort((a, b) => b.length - a.length);
  
  for (const kw of sortedKeywords) {
    if (!kw) continue;
    const escaped = escapeRegex(kw);
    const regex = new RegExp(`(${escaped})`, 'gi');
    highlighted = highlighted.replace(regex, '**$1**');
  }
  return highlighted;
};

/**
 * Calculate relevance score for ranking.
 */
const calculateRelevanceScore = (resource, keywords, query) => {
  let score = 0;
  const titleNorm = normalizeText(resource.title);
  const descNorm  = normalizeText(resource.description);
  const textNorm  = normalizeText(resource.extractedText || '');
  const catNorm   = normalizeText(resource.uiCategory || resource.category || '');
  const platformNorm = normalizeText(resource.platform || '');
  const tagNorms  = (resource.tags || []).map(normalizeText);

  const queryNorm = normalizeText(query);
  if (queryNorm.length > 2) {
    if (titleNorm.includes(queryNorm)) score += 100;
    if (descNorm.includes(queryNorm)) score += 50;
    if (textNorm.includes(queryNorm)) score += 30;
  }

  for (const kw of keywords) {
    // Title match
    if (titleNorm.includes(kw)) {
      score += 50;
    }
    // Tag match
    if (tagNorms.some((t) => t.includes(kw))) {
      score += 30;
    }
    // Category or Platform match
    if (catNorm.includes(kw) || platformNorm.includes(kw)) {
      score += 20;
    }
    // Description match
    if (descNorm.includes(kw)) {
      score += 15;
    }
    // Extracted PDF text match (count frequency, max limit of 5 to avoid ranking bias)
    const occurrences = (textNorm.match(new RegExp(escapeRegex(kw), 'g')) || []).length;
    if (occurrences > 0) {
      score += 10 + Math.min(occurrences, 5) * 2;
    }
  }

  return score;
};

/**
 * Retrieval-only Summarize Service replacement
 * Finds matches, scores, and formats the output to fit the existing UI.
 */
export const summarizeWithContext = async (query) => {
  const startTime = Date.now();
  
  // Extract search terms
  const keywords = extractKeywords(query);
  const searchKeywords = keywords.length > 0 ? keywords : [query.trim().toLowerCase()];

  // Build MongoDB query matching title, description, tags or PDF text
  const regexes = searchKeywords.map((kw) => new RegExp(escapeRegex(kw), 'i'));
  const mongoFilter = {
    $or: [
      { title: { $in: regexes } },
      { description: { $in: regexes } },
      { tags: { $in: regexes } },
      { extractedText: { $in: regexes } },
    ],
  };

  // Perform search across the database
  const candidates = await Resource.find(mongoFilter);

  // Score and sort matched candidates by relevance
  const scored = candidates
    .map((r) => ({
      resource: r,
      score: calculateRelevanceScore(r, searchKeywords, query),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  // Detailed backend logs
  const duration = Date.now() - startTime;
  console.log(`[RETRIEVAL ENGINE] Search query: "${query}"`);
  console.log(`[RETRIEVAL ENGINE] Collections searched: Resource (title, description, tags, extractedText)`);
  console.log(`[RETRIEVAL ENGINE] Number of resources matched: ${scored.length}`);
  console.log(`[RETRIEVAL ENGINE] Search execution time: ${duration}ms`);

  // If no resources match
  if (scored.length === 0) {
    return {
      intent: `Search for "${query}"`,
      found: false,
      noResourcesMessage: 'No relevant resources found in your Academic Hub.',
      summaryPoints: [],
      keyConcepts: [],
      detailedExplanation: '',
      useCases: [],
      sources: [],
    };
  }

  const topMatches = scored.slice(0, 8);

  // 1. Build summaryPoints (showing high level info of matches)
  const summaryPoints = topMatches.map(({ resource, score }) => {
    const platformPart = resource.platform ? ` via ${resource.platform}` : '';
    return `Found "${resource.title}" (${resource.category}${platformPart}) [Score: ${score}]`;
  });

  // 2. Build keyConcepts (unique tags or matched keywords)
  const uniqueTags = new Set();
  topMatches.forEach(({ resource }) => {
    if (resource.tags) {
      resource.tags.forEach((tag) => uniqueTags.add(tag));
    }
  });
  searchKeywords.forEach((kw) => {
    if (query.toLowerCase().includes(kw)) {
      uniqueTags.add(kw);
    }
  });
  const keyConcepts = [...uniqueTags].slice(0, 8);

  // 3. Build detailedExplanation report listing matches with snippets and scores
  let detailedExplanation = `📂 Matches Found: ${scored.length} resource(s)\n⏱️ Search Execution Time: ${duration}ms\n\n`;

  topMatches.forEach(({ resource, score }, index) => {
    const idx = index + 1;
    const filePart = resource.fileName ? `\n   File Name: ${resource.fileName}` : '';
    const platformPart = resource.platform ? `\n   Platform: ${resource.platform}` : '';
    const linkPart = resource.link ? `\n   Link: ${resource.link}` : '';

    let rawSnippet = '';
    if (resource.extractedText) {
      rawSnippet = extractSnippet(resource.extractedText, searchKeywords);
    } else if (resource.description) {
      rawSnippet = extractSnippet(resource.description, searchKeywords);
    } else {
      rawSnippet = 'No description or text content available for this resource.';
    }

    const snippet = highlightKeywords(rawSnippet, searchKeywords);
    const highlightedTitle = highlightKeywords(resource.title, searchKeywords);

    detailedExplanation += `### [${idx}] ${highlightedTitle}\n`;
    detailedExplanation += `   Type: ${resource.resourceType || 'link'} | Category: ${resource.category}${platformPart}${filePart}${linkPart}\n`;
    detailedExplanation += `   Relevance Score: ${score}\n`;
    detailedExplanation += `   Tags: ${(resource.tags || []).join(', ') || 'None'}\n\n`;
    detailedExplanation += `   **Matched Content Snippet:**\n   "${snippet}"\n\n`;
    detailedExplanation += `--------------------------------------------------\n\n`;
  });

  // 4. Build useCases (categories or specific formats of matching items)
  const uniqueCategories = new Set(topMatches.map(({ resource }) => `${resource.category} resource`));
  const useCases = [...uniqueCategories].slice(0, 5);

  // 5. Build sources list formatted exactly for the UI SourceCard rendering
  const sources = topMatches.map(({ resource }, index) => ({
    id: index + 1,
    title: resource.title,
    url: resource.link,
    category: resource.uiCategory || resource.category,
    tags: resource.tags || [],
  }));

  return {
    intent: `Search for "${query}"`,
    found: true,
    noResourcesMessage: null,
    summaryPoints,
    keyConcepts,
    detailedExplanation,
    useCases,
    sources,
  };
};
