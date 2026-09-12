/**
 * quiz.service.js
 *
 * AI quiz generation from PDF content or resource text.
 * Uses Gemini to generate structured MCQ quiz JSON.
 */
import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

let genAI = null;
if (env.geminiApiKey) {
  try {
    genAI = new GoogleGenerativeAI(env.geminiApiKey);
  } catch (err) {
    console.warn('[Quiz Service] Failed to initialize Gemini:', err.message);
  }
}

/**
 * Generate a multiple-choice quiz from resource content.
 * @param {string} title - resource title
 * @param {string} content - extracted text or description
 * @param {number} count - number of questions (5, 10, or 15)
 * @returns {Promise<Array<{question, options, correctAnswer, explanation, topic}>>}
 */
export async function generateQuiz(title, content, count = 10) {
  if (!content || content.trim().length < 50) {
    throw new Error('Insufficient content to generate a quiz. Please ensure the resource has meaningful text content.');
  }

  const contentSample = content.slice(0, 8000);
  const targetCount = [5, 10, 15].includes(count) ? count : 10;

  if (!genAI) {
    throw new Error('AI service is not configured. Please set GEMINI_API_KEY in environment variables.');
  }

  const prompt = `You are an expert academic quiz generator. Create exactly ${targetCount} multiple-choice questions from the following resource titled "${title}".

Content:
${contentSample}

Return ONLY a JSON array with exactly ${targetCount} question objects. Each object must have:
{
  "question": "A clear, unambiguous question",
  "options": ["Option A text", "Option B text", "Option C text", "Option D text"],
  "correctAnswer": 0,
  "explanation": "A 1-2 sentence explanation of why this answer is correct",
  "topic": "The specific concept being tested"
}

Rules:
- Return ONLY the JSON array. No markdown, no explanation, no code fences.
- Each question must have EXACTLY 4 options.
- correctAnswer is the 0-indexed position of the correct option in the options array.
- Options must be plausible but only one clearly correct.
- Questions must test actual understanding of the content, not trick questions.
- Do not hallucinate information not present in the content.
- Vary the difficulty and topics covered.
- explanations must cite why the other options are wrong or why the correct one is right.`;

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
        console.warn(`[Quiz Service] Model '${modelName}' failed: ${err.message}`);
      }
    }

    if (!raw && lastError) throw lastError;

    raw = raw.replace(/^```json?\s*/i, '').replace(/```\s*$/i, '').trim();

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      throw new Error('AI returned invalid quiz format (expected array)');
    }

    return parsed
      .filter(
        (q) =>
          q.question &&
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          typeof q.correctAnswer === 'number',
      )
      .map((q) => ({
        question: String(q.question).trim(),
        options: q.options.map((opt) => String(opt).trim()),
        correctAnswer: Math.min(Math.max(Math.round(q.correctAnswer), 0), 3),
        explanation: String(q.explanation || '').trim(),
        topic: String(q.topic || '').trim(),
      }))
      .slice(0, targetCount);
  } catch (err) {
    console.error('[Quiz Service] Generation failed:', err.message);
    if (err.message.includes('Insufficient') || err.message.includes('not configured')) throw err;
    throw new Error('Failed to generate quiz. The AI service encountered an error. Please try again.');
  }
}
