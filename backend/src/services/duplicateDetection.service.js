/**
 * duplicateDetection.service.js
 *
 * Detects exact and near-duplicate resources using:
 * Layer 1: Normalized URL + content hash comparison (exact)
 * Layer 2: Title + keyword similarity scoring (near-duplicate)
 */
import crypto from 'crypto';
import Resource from '../../database/resource.model.js';

/**
 * Normalize a URL for comparison:
 * - Lowercase
 * - Remove trailing slashes
 * - Remove common tracking parameters (utm_source etc.)
 * - Remove www prefix
 * - Remove protocol (http/https)
 */
export function normalizeUrl(url) {
  if (!url || typeof url !== 'string') return '';

  try {
    const parsed = new URL(url.trim().toLowerCase());
    // Remove tracking params
    const TRACKING_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'fbclid', 'gclid'];
    TRACKING_PARAMS.forEach((p) => parsed.searchParams.delete(p));

    const hostname = parsed.hostname.replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    const search = parsed.searchParams.toString();

    return `${hostname}${path}${search ? '?' + search : ''}`;
  } catch {
    // Not a valid URL - return normalized string
    return url.trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
  }
}

/**
 * Generate a hash for content-based duplicate detection (e.g., uploaded files).
 */
export function hashContent(content) {
  if (!content) return '';
  return crypto.createHash('sha256').update(String(content).slice(0, 10000)).digest('hex');
}

/**
 * Compute a simple text similarity score between two strings (Jaccard token similarity).
 */
function tokenSimilarity(a, b) {
  const tokenize = (str) =>
    new Set(
      String(str || '')
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 2),
    );

  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  const intersection = new Set([...setA].filter((t) => setB.has(t)));
  const union = new Set([...setA, ...setB]);
  return Math.round((intersection.size / union.size) * 100);
}

/**
 * Check for exact duplicate by normalized URL or content hash.
 * @param {string} url
 * @param {string} contentHash
 * @returns {Promise<object|null>} existing resource or null
 */
export async function findExactDuplicate(owner, url, contentHash) {
  const normalized = normalizeUrl(url);

  const query = { owner, $or: [] };
  if (normalized) query.$or.push({ normalizedUrl: normalized });
  if (contentHash) query.$or.push({ contentHash });

  if (query.$or.length === 0) return null;

  const existing = await Resource.findOne(query).select('_id title link uiCategory category createdAt').lean();
  return existing || null;
}

/**
 * Find near-duplicate resources using title and tag similarity.
 * @param {string} title
 * @param {string[]} tags
 * @param {string} excludeId - exclude this resource from results (for update flows)
 * @param {number} threshold - minimum similarity % to consider a near-duplicate (default 65)
 * @returns {Promise<Array<{resource, similarity}>>}
 */
export async function findSimilarResources(owner, title, tags = [], excludeId = null, threshold = 65) {
  // Fetch a broad set of recent resources to compare against
  const query = excludeId ? { owner, _id: { $ne: excludeId } } : { owner };
  const candidates = await Resource.find(query)
    .select('_id title description tags uiCategory category link createdAt')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const queryText = `${title} ${tags.join(' ')}`;

  const results = candidates
    .map((candidate) => {
      const candidateText = `${candidate.title} ${(candidate.tags || []).join(' ')} ${candidate.description || ''}`;
      const similarity = tokenSimilarity(queryText, candidateText);
      return { resource: candidate, similarity };
    })
    .filter((r) => r.similarity >= threshold)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5);

  return results;
}
