/**
 * aiTagging.service.js
 *
 * AI-powered resource analysis, auto-tagging, and classification.
 * Uses the existing Gemini AI client via @google/generative-ai.
 * Falls back gracefully when AI is unavailable.
 */
import { generateJson, geminiConfigured } from './gemini.js';

// ─── Known subject/topic keyword map for fast local fallback ──
const SUBJECT_KEYWORD_MAP = [
  { subject: 'Operating Systems', keywords: ['os', 'operating system', 'process', 'memory management', 'deadlock', 'semaphore', 'thread', 'cpu scheduling', 'virtual memory', 'page fault'] },
  { subject: 'Data Structures & Algorithms', keywords: ['dsa', 'data structure', 'algorithm', 'array', 'linked list', 'tree', 'graph', 'dp', 'dynamic programming', 'sorting', 'binary search', 'recursion', 'stack', 'queue', 'heap'] },
  { subject: 'Web Development', keywords: ['react', 'next.js', 'vue', 'angular', 'html', 'css', 'javascript', 'typescript', 'node.js', 'express', 'rest api', 'frontend', 'backend', 'fullstack'] },
  { subject: 'Machine Learning', keywords: ['ml', 'machine learning', 'deep learning', 'neural network', 'ai', 'model', 'training', 'classification', 'regression', 'clustering', 'nlp', 'computer vision'] },
  { subject: 'Database Systems', keywords: ['dbms', 'database', 'sql', 'nosql', 'mongodb', 'postgresql', 'mysql', 'orm', 'indexing', 'query', 'normalization', 'transaction'] },
  { subject: 'System Design', keywords: ['system design', 'architecture', 'microservices', 'scalability', 'load balancer', 'cache', 'cdn', 'api gateway', 'distributed', 'kafka', 'redis'] },
  { subject: 'Competitive Programming', keywords: ['leetcode', 'codeforces', 'competitive programming', 'cp', 'problem solving', 'contest', 'atcoder'] },
  { subject: 'Network Engineering', keywords: ['networking', 'tcp', 'udp', 'http', 'dns', 'ip', 'routing', 'socket', 'firewall', 'vpn', 'protocol'] },
  { subject: 'Cyber Security', keywords: ['security', 'cybersecurity', 'encryption', 'authentication', 'ssl', 'vulnerability', 'hacking', 'penetration testing'] },
  { subject: 'DevOps', keywords: ['devops', 'docker', 'kubernetes', 'ci/cd', 'jenkins', 'aws', 'azure', 'cloud', 'deployment', 'infrastructure'] },
];

function localFallbackAnalysis(title, description, tags = [], category = '') {
  const text = `${title} ${description} ${tags.join(' ')} ${category}`.toLowerCase();

  let detectedSubject = 'Computer Science';
  let maxScore = 0;

  for (const { subject, keywords } of SUBJECT_KEYWORD_MAP) {
    const score = keywords.filter((kw) => text.includes(kw)).length;
    if (score > maxScore) {
      maxScore = score;
      detectedSubject = subject;
    }
  }

  // Extract potential topics from tags and title words
  const topicWords = [...new Set([
    ...tags.map((t) => t.charAt(0).toUpperCase() + t.slice(1)),
    ...title.split(/\s+/).filter((w) => w.length > 3).slice(0, 3),
  ])].slice(0, 5);

  // Estimate difficulty from common keywords
  let difficulty = 'Intermediate';
  if (text.match(/beginner|introduction|basics|getting started|101|fundamental/)) difficulty = 'Beginner';
  if (text.match(/advanced|expert|production|optimization|deep dive|internals/)) difficulty = 'Advanced';

  return {
    subject: detectedSubject,
    category: category || 'Computer Science',
    topics: topicWords,
    tags: tags.length > 0 ? tags : [detectedSubject.toLowerCase().replace(/ /g, '-')],
    difficulty,
    contentType: category?.includes('PDF') || category?.includes('Notes') ? 'Notes' : 'Resource',
    source: 'heuristic',
  };
}

/**
 * Analyze a resource and generate structured AI metadata.
 * @param {object} resource - resource object with title, description, tags, extractedText, category
 * @returns {Promise<{subject, topics, tags, difficulty, contentType}>}
 */
export async function analyzeResourceWithAI(resource) {
  const { title, description = '', tags = [], extractedText = '', category = '', uiCategory = '' } = resource;

  const contentSample = extractedText
    ? extractedText.slice(0, 3000)
    : `${title}\n${description}`;

  const displayCategory = uiCategory || category;

  if (!geminiConfigured()) {
    console.log('[AI Tagging] Gemini not available, using local fallback analysis');
    return localFallbackAnalysis(title, description, tags, displayCategory);
  }

  const prompt = `You are an academic resource classifier. Analyze the following resource and return ONLY a valid JSON object.

Resource Title: ${title}
Platform/Category: ${displayCategory}
Description: ${description || 'Not provided'}
Tags: ${tags.join(', ') || 'None'}
${contentSample ? `\nContent Sample:\n${contentSample}\n` : ''}

Return a JSON object with EXACTLY these fields:
{
  "subject": "string (e.g. 'Data Structures & Algorithms', 'Operating Systems', 'Web Development', 'Machine Learning', 'Database Systems', 'System Design', 'Competitive Programming', 'Network Engineering', 'Cyber Security', 'DevOps', 'Mathematics', 'Physics', 'Other')",
  "category": "string (specific subcategory within the subject)",
  "topics": ["array", "of", "3-6", "key", "topic", "strings"],
  "tags": ["array", "of", "3-8", "relevant", "lowercase-hyphenated", "tags"],
  "difficulty": "one of: Beginner, Intermediate, Advanced",
  "contentType": "one of: Notes, Tutorial, Problem Set, Research Paper, Documentation, Video Lecture, Article, Repository, Other"
}

Rules:
- Return ONLY the JSON object. No markdown, no explanation, no code fences.
- tags must be lowercase with hyphens, e.g. 'dynamic-programming'
- topics should be title-cased, e.g. 'Dynamic Programming'
- Be concise and accurate based on the actual content`;

  try {
    const parsed = await generateJson(prompt);

    // Validate required fields
    if (!parsed.subject || !Array.isArray(parsed.topics) || !Array.isArray(parsed.tags)) {
      throw new Error('Invalid AI response structure');
    }

    return {
      subject: String(parsed.subject || '').trim(),
      category: String(parsed.category || '').trim(),
      topics: (parsed.topics || []).map(String).filter(Boolean).slice(0, 6),
      tags: (parsed.tags || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean).slice(0, 8),
      difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(parsed.difficulty)
        ? parsed.difficulty
        : 'Intermediate',
      contentType: String(parsed.contentType || 'Other').trim(),
      source: 'gemini',
    };
  } catch (err) {
    console.warn('[AI Tagging] AI analysis failed, using local fallback:', err.message);
    return localFallbackAnalysis(title, description, tags, displayCategory);
  }
}
