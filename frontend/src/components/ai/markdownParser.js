/**
 * Parses a raw Markdown string (from the LLM) into an array of typed sections
 * so each can be rendered with a dedicated React component.
 */

const SECTION_MAP = {
  // heading aliases → canonical type
  summary: 'summary',
  overview: 'summary',
  'executive summary': 'summary',
  introduction: 'summary',

  'key points': 'keyPoints',
  'key takeaways': 'keyPoints',
  highlights: 'keyPoints',
  takeaways: 'keyPoints',

  'technical details': 'technicalDetails',
  'implementation details': 'technicalDetails',
  'technical overview': 'technicalDetails',
  details: 'technicalDetails',

  'architecture / approach': 'architecture',
  architecture: 'architecture',
  approach: 'architecture',
  methodology: 'architecture',
  'system design': 'architecture',

  'technologies used': 'technologies',
  technologies: 'technologies',
  'tech stack': 'technologies',
  tools: 'technologies',
  'tools & technologies': 'technologies',
  stack: 'technologies',

  'achievements / results': 'results',
  achievements: 'results',
  results: 'results',
  outcomes: 'results',
  'performance metrics': 'results',

  'important concepts': 'concepts',
  concepts: 'concepts',
  definitions: 'concepts',
  glossary: 'concepts',
  'key terms': 'concepts',

  'references': 'references',
  sources: 'references',
  bibliography: 'references',
  citations: 'references',

  conclusion: 'conclusion',
  'final thoughts': 'conclusion',
  summary: 'conclusion',
  'closing thoughts': 'conclusion',

  code: 'code',
};

function resolveType(heading) {
  const lower = heading.toLowerCase().trim();
  return SECTION_MAP[lower] || 'generic';
}

/**
 * Split markdown text on H1/H2/H3 headings and return array of { type, title, raw, items }
 */
function sanitizeRawText(text) {
  if (!text) return '';
  return text
    .replace(/\\text\s*\{([^}]*)\}/g, '$1')
    .replace(/\\(longrightarrow|rightarrow|to)/g, ' → ')
    .replace(/\\(leftarrow|left-]+)/g, ' ← ')
    .replace(/\\frac\s*\{([^}]*)\}\s*\{([^}]*)\}/g, '($1 / $2)')
    .replace(/\\\(|\\\)|\\\[|\\\]|\$\$|\$/g, ' ')
    .replace(/\\(begin|end)\s*\{[^}]*\}/g, ' ');
}

export function parseMarkdown(text) {
  if (!text) return [];

  const cleanText = sanitizeRawText(text);
  const lines = cleanText.split('\n');
  const sections = [];
  let currentSection = null;

  const pushCurrent = () => {
    if (currentSection) {
      currentSection.raw = currentSection.lines.join('\n').trim();
      delete currentSection.lines;
      if (currentSection.raw || currentSection.title) {
        sections.push(currentSection);
      }
    }
  };

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);

    if (h1) {
      pushCurrent();
      currentSection = { type: 'title', title: h1[1].trim(), lines: [] };
    } else if (h2) {
      pushCurrent();
      const heading = h2[1].trim();
      currentSection = { type: resolveType(heading), title: heading, lines: [] };
    } else if (h3) {
      pushCurrent();
      const heading = h3[1].trim();
      currentSection = { type: resolveType(heading), title: heading, lines: [], isSubsection: true };
    } else {
      if (!currentSection) {
        currentSection = { type: 'generic', title: '', lines: [] };
      }
      currentSection.lines.push(line);
    }
  }
  pushCurrent();

  // Post-process: extract bullets and key:value pairs from raw text
  return sections.map((s) => ({
    ...s,
    items: extractBullets(s.raw),
    pairs: extractPairs(s.raw),
    codeBlocks: extractCodeBlocks(s.raw),
    plainText: stripBullets(s.raw),
  }));
}

function extractBullets(raw) {
  if (!raw) return [];
  return raw
    .split('\n')
    .filter((l) => /^[-*•]\s/.test(l.trim()))
    .map((l) => l.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);
}

function extractPairs(raw) {
  if (!raw) return [];
  const pairs = [];
  raw.split('\n').forEach((l) => {
    const m = l.match(/^\*?\*?([^:*]+?)\*?\*?:\s*(.+)$/);
    if (m && m[1] && m[2]) {
      pairs.push({ key: m[1].trim(), value: m[2].trim() });
    }
  });
  return pairs;
}

function extractCodeBlocks(raw) {
  if (!raw) return [];
  const blocks = [];
  const re = /```(\w*)\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    blocks.push({ lang: m[1] || 'text', code: m[2].trim() });
  }
  return blocks;
}

function stripBullets(raw) {
  if (!raw) return '';
  return raw
    .split('\n')
    .filter((l) => !/^[-*•]\s/.test(l.trim()) && !/^```/.test(l.trim()))
    .join('\n')
    .trim();
}
