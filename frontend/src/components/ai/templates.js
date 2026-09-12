/**
 * Response templates shown to the user before they submit.
 * The `systemPromptHint` is appended to the LLM system prompt to steer formatting.
 */
export const TEMPLATES = [
  {
    id: 'default',
    label: 'Auto-Detect',
    emoji: '✨',
    description: 'Best format detected automatically',
    systemPromptHint: '',
  },
  {
    id: 'professional_summary',
    label: 'Professional Summary',
    emoji: '📄',
    description: 'Executive-style professional overview',
    systemPromptHint:
      'Generate an executive-level professional summary. Use formal language, structured sections (Summary, Key Points, Achievements, Conclusion). No emojis. Suitable for portfolio or LinkedIn.',
  },
  {
    id: 'study_notes',
    label: 'Study Notes',
    emoji: '📒',
    description: 'Concise bullet-point study material',
    systemPromptHint:
      'Generate concise study notes. Focus on definitions, formulas, and exam-relevant concepts. Use clear bullet points. Avoid long paragraphs. Include Important Concepts section.',
  },
  {
    id: 'exam_notes',
    label: 'Exam Prep',
    emoji: '🧪',
    description: 'Exam-focused revision points',
    systemPromptHint:
      'Generate exam preparation notes. List key facts, definitions, formulas, and likely exam questions. Use numbered lists. Highlight critical points. Be concise and scannable.',
  },
  {
    id: 'research_summary',
    label: 'Research Paper',
    emoji: '🔬',
    description: 'Problem, methodology, results, findings',
    systemPromptHint:
      'Generate a structured research paper summary with: Research Problem, Methodology, Results, Key Findings, Conclusion. Be precise and use academic language.',
  },
  {
    id: 'project_docs',
    label: 'Project Documentation',
    emoji: '🏗',
    description: 'Problem, architecture, tech, results',
    systemPromptHint:
      'Generate project documentation with: Problem Statement, Architecture/Approach, Technologies Used, Implementation Details, Results, Conclusion. Suitable for GitHub README or portfolio.',
  },
  {
    id: 'resume_summary',
    label: 'Resume Summary',
    emoji: '👔',
    description: 'Skills, projects, achievements',
    systemPromptHint:
      'Generate a professional resume-style summary with: Professional Summary, Skills, Key Projects, Achievements. Use concise bullet points. Quantify results when possible.',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    emoji: '🃏',
    description: 'Q&A format for active recall',
    systemPromptHint:
      'Generate flashcard-style content. Format each card as: Q: [question] / A: [answer]. Cover key concepts, definitions, and important facts. Keep answers under 2 sentences.',
  },
  {
    id: 'technical_docs',
    label: 'Technical Documentation',
    emoji: '🛠',
    description: 'API-style technical reference',
    systemPromptHint:
      'Generate technical documentation. Include: Overview, Architecture, Technologies Used, Implementation Details, Configuration, Usage Examples, Conclusion. Use developer-friendly language.',
  },
  {
    id: 'interview_notes',
    label: 'Interview Notes',
    emoji: '🎤',
    description: 'Interview-ready talking points',
    systemPromptHint:
      'Generate interview preparation notes. Focus on: key talking points, technical skills demonstrated, project achievements, problem-solving examples. Format as concise bullet points.',
  },
  {
    id: 'code_explanation',
    label: 'Code Explanation',
    emoji: '💻',
    description: 'Code walkthrough and analysis',
    systemPromptHint:
      'Generate a code explanation with: Overview, Architecture, Key Functions/Components, Implementation Decisions, Technologies, Usage Examples. Use technical but clear language. Include code snippets if relevant.',
  },
  {
    id: 'meeting_notes',
    label: 'Meeting Notes',
    emoji: '📋',
    description: 'Action items and decisions',
    systemPromptHint:
      'Generate structured meeting notes with: Summary, Key Decisions, Action Items, Next Steps. Use bullet points. Be concise and clear.',
  },
];

export function getTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
}
