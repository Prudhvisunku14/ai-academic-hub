/**
 * flashcard.service.js
 *
 * AI flashcard generation from PDF content or resource text.
 * Uses Gemini to generate structured flashcard JSON.
 */
import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

let genAI = null;
if (env.geminiApiKey) {
  try {
    genAI = new GoogleGenerativeAI(env.geminiApiKey);
  } catch (err) {
    console.warn('[Flashcard Service] Failed to initialize Gemini:', err.message);
  }
}

/**
 * Generate flashcards from resource content.
 * @param {string} title - resource title
 * @param {string} content - extracted text or description
 * @param {number} count - number of flashcards to generate (default 10)
 * @returns {Promise<Array<{question, answer, topic, difficulty}>>}
 */
export async function generateFlashcards(title, content, count = 10) {
  if (!content || content.trim().length < 50) {
    throw new Error('Insufficient content to generate flashcards. Please ensure the resource has meaningful text content.');
  }

  // Limit content to avoid token overflows
  const contentSample = content.slice(0, 8000);
  const targetCount = Math.min(Math.max(count, 5), 20);

  if (!genAI) {
    throw new Error('AI service is not configured. Please set GEMINI_API_KEY in environment variables.');
  }

  const prompt = `You are an expert academic tutor. Generate exactly ${targetCount} high-quality flashcards from the following resource titled "${title}".

Content:
${contentSample}

Return ONLY a JSON array with exactly ${targetCount} flashcard objects. Each object must have:
{
  "question": "A clear, specific question testing understanding of a key concept",
  "answer": "A precise, complete answer (2-4 sentences)",
  "topic": "The specific topic or sub-concept this tests",
  "difficulty": "one of: Easy, Medium, Hard"
}

Rules:
- Return ONLY the JSON array. No markdown, no explanation, no code fences.
- Questions must test real understanding, not just recall.
- Avoid trivial or duplicate questions.
- Cover the most important concepts from the content.
- Each answer should be self-contained and complete.
- Vary difficulty: roughly 30% Easy, 50% Medium, 20% Hard.`;

  try {
    const candidateModels = [
      env.geminiModel,
      'gemini-1.5-flash',
      'gemini-2.0-flash',
      'gemini-2.5-flash',
      'gemini-1.5-pro',
      'gemini-flash-latest',
    ].filter(Boolean);
    const modelsToTry = [...new Set(candidateModels)];

    let raw = '';
    let lastError = null;

    for (const modelName of modelsToTry) {
      try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent(prompt);
        raw = result.response.text().trim();
        if (raw) break;
      } catch (err) {
        lastError = err;
        console.warn(`[Flashcard Service] Model '${modelName}' failed: ${err.message}`);
      }
    }

    if (!raw && lastError) throw lastError;

    raw = raw.replace(/^```json?\s*/i, '').replace(/```\s*$/i, '').trim();

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      throw new Error('AI returned invalid flashcard format (expected array)');
    }

    return parsed
      .filter((card) => card.question && card.answer)
      .map((card) => ({
        question: String(card.question).trim(),
        answer: String(card.answer).trim(),
        topic: String(card.topic || '').trim(),
        difficulty: ['Easy', 'Medium', 'Hard'].includes(card.difficulty) ? card.difficulty : 'Medium',
      }))
      .slice(0, targetCount);
  } catch (err) {
    console.error('[Flashcard Service] Generation failed:', err.message);
    if (err.message.includes('Insufficient') || err.message.includes('not configured')) throw err;
    throw new Error('Failed to generate flashcards. The AI service encountered an error. Please try again.');
  }
}
