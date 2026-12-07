/** The single Gemini client of the Node API (used only for resource tagging). */
import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

let model = null;

export const geminiConfigured = () => Boolean(env.geminiApiKey);

export async function generateJson(prompt) {
  if (!geminiConfigured()) throw new Error('GEMINI_API_KEY is not configured');
  if (!model) {
    model = new GoogleGenerativeAI(env.geminiApiKey).getGenerativeModel({
      model: env.geminiModel,
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    });
  }
  const result = await model.generateContent(prompt);
  const raw = result.response.text().trim().replace(/^```json?\s*/i, '').replace(/```\s*$/i, '');
  return JSON.parse(raw);
}

export const _setModelForTests = (m) => {
  model = m;
};
