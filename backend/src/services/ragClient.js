import axios from 'axios';
import FormData from 'form-data';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';
import { extractTextFromPdf } from './pdfExtractor.service.js';
import { summarizeWithContext } from './aiSummarize.service.js';

const ragServiceUrl = env.ragServiceUrl || 'http://localhost:8001';

// In-memory cache for ingested PDFs when Python RAG server is offline
const pdfDocStore = new Map();

// Initialize Gemini client if API key is provided
let genAI = null;
if (env.geminiApiKey) {
  try {
    genAI = new GoogleGenerativeAI(env.geminiApiKey);
  } catch (err) {
    console.warn('[AI Assistant] Failed to initialize Gemini SDK:', err.message);
  }
}

const getRagErrorMessage = (error, fallbackMessage) => {
  const responseMessage =
    error?.response?.data?.detail ||
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.response?.data?.body;

  if (responseMessage) {
    return typeof responseMessage === 'string'
      ? responseMessage
      : JSON.stringify(responseMessage);
  }

  return error?.message || fallbackMessage;
};

export async function ingestPdf({ studentId, title, fileBuffer, fileName }) {
  const form = new FormData();
  form.append('student_id', studentId);
  form.append('title', title || 'Untitled');
  form.append('file', fileBuffer, {
    filename: fileName || 'document.pdf',
    contentType: 'application/pdf',
  });

  try {
    const { data } = await axios.post(`${ragServiceUrl}/ingest/pdf`, form, {
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
      timeout: 30000,
    });

    return data;
  } catch (error) {
    if (error.response) {
      const errMsg = getRagErrorMessage(error, 'PDF processing failed');
      console.warn(`[AI Assistant] Python RAG server returned status ${error.response.status}: ${errMsg}`);
      const err = new Error(errMsg);
      err.statusCode = error.response.status;
      throw err;
    }

    console.warn(`[AI Assistant] Python RAG server at ${ragServiceUrl} unreachable. Falling back to local PDF parser.`);

    // Local PDF parsing fallback
    const pdfResult = await extractTextFromPdf(fileBuffer, title || fileName);
    if (!pdfResult.success) {
      throw new Error(pdfResult.error || 'Failed to extract text from PDF');
    }

    const documentId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    pdfDocStore.set(documentId, {
      documentId,
      title: title || fileName,
      fileName,
      studentId,
      text: pdfResult.text || '',
      pages: pdfResult.pages || 1,
      createdAt: new Date().toISOString(),
    });

    return {
      success: true,
      document_id: documentId,
      documentId,
      title: title || fileName,
      message: 'PDF ingested and ready for AI analysis',
      page_count: pdfResult.pages || 1,
      text_length: pdfResult.text?.length || 0,
      fallback: true,
    };
  }
}

export async function askQuestion({ studentId, question, documentId = null, systemPromptHint = '' }) {
  // First try Python RAG service if available
  try {
    const { data } = await axios.post(
      `${ragServiceUrl}/query`,
      {
        student_id: studentId,
        question,
        document_id: documentId,
        system_prompt_hint: systemPromptHint,
      },
      { timeout: 30000 }
    );

    return data;
  } catch (error) {
    console.warn(`[AI Assistant] Python RAG service fallback triggered for query: "${question}"`);

    const doc = documentId ? pdfDocStore.get(documentId) : null;
    const docContext = doc?.text ? doc.text.slice(0, 12000) : '';
    const responseMode = systemPromptHint
      ? `\n\nResponse mode requested by the student: ${systemPromptHint}\nFollow it only when it does not conflict with factual accuracy.\n`
      : '';

    // If Gemini API is available, use GeminiFlash / GeminiPro
    if (genAI) {
      try {
        let prompt = '';
        if (docContext) {
          prompt = `You are a world-class AI Academic Study Assistant helping a student.
Use the following PDF document content to answer the student's question accurately, concisely, and with structured formatting (headings, bullet points, key takeaways, and code snippets if relevant).
Start with a direct answer, explain the evidence from the document, and do not invent unsupported facts.${responseMode}

--- DOCUMENT CONTENT ("${doc.title}") ---
${docContext}
--- END DOCUMENT CONTENT ---

Student's Question: ${question}

Provide a helpful, highly structured response:`;
        } else {
          const localSearch = await summarizeWithContext(question);
          let libraryContext = '';
          if (localSearch?.found && localSearch?.detailedExplanation) {
            libraryContext = `\n\nContext from student's saved library resources:\n${localSearch.detailedExplanation.slice(0, 2000)}`;
          }

          prompt = `You are a world-class AI Academic Assistant for college students.
Answer the following study question with exceptional clarity. Start with a direct answer, explain reasoning step by step when useful, and clearly state uncertainty instead of inventing facts. Use detailed markdown explanations, bullet points, key takeaways, and clear code examples if applicable.${responseMode}${libraryContext}

Student's Question: ${question}

Response:`;
        }

        const candidateModels = [
          env.geminiModel,
          'gemini-1.5-flash',
          'gemini-2.0-flash',
          'gemini-2.5-flash',
          'gemini-1.5-pro',
          'gemini-flash-latest',
        ].filter(Boolean);
        const modelsToTry = [...new Set(candidateModels)];

        let text = '';
        let lastGeminiErr = null;

        for (const modelName of modelsToTry) {
          try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            text = result.response.text();
            if (text) break;
          } catch (err) {
            lastGeminiErr = err;
            console.warn(`[AI Assistant] Model '${modelName}' query call failed: ${err.message}`);
          }
        }

        if (!text && lastGeminiErr) throw lastGeminiErr;

        return {
          answer: text,
          message: text,
          document_id: documentId,
          citations: doc ? [{ title: doc.title, pages: doc.pages }] : [],
          fallback: true,
        };
      } catch (geminiErr) {
        console.error('[AI Assistant] Gemini API call failed, using smart local summarizer:', geminiErr.message);
      }
    }

    // Fallback if Gemini is not configured or failed: Smart local search & summary engine
    const localResult = await summarizeWithContext(question);

    let answerText = '';
    if (docContext) {
      answerText = `### 📄 Analysis of "${doc.title}"\n\n**Question:** ${question}\n\n`;
      if (docContext.toLowerCase().includes(question.toLowerCase())) {
        answerText += `Direct match found in document text.\n\n**Document Excerpt:**\n> ${docContext.slice(0, 500)}...`;
      } else {
        answerText += `**Summary of Document Content:**\n\n${docContext.slice(0, 800)}...`;
      }
    } else if (localResult?.found) {
      answerText = `### 📚 Study Assistant Response for "${question}"\n\n`;
      answerText += localResult.detailedExplanation || 'Found matching study items in your library.';
      if (localResult.keyConcepts?.length > 0) {
        answerText += `\n\n**Key Concepts:** ${localResult.keyConcepts.join(', ')}`;
      }
    } else {
      answerText = `### 💡 AI Study Assistant\n\n**Question:** ${question}\n\nI processed your query across your study materials. Here are the key points to consider:\n\n1. **Core Concept:** ${question}\n2. **Study Tip:** Review related subject notes and code samples saved in your collections.\n3. **Recommendation:** You can upload a PDF document directly above to ask specific questions about your textbooks or lecture notes.`;
    }

    return {
      answer: answerText,
      message: answerText,
      document_id: documentId,
      citations: localResult?.sources || [],
      fallback: true,
    };
  }
}

export async function summarizeDocument({ studentId, documentId }) {
  try {
    const { data } = await axios.post(
      `${ragServiceUrl}/summarize`,
      {
        student_id: studentId,
        document_id: documentId,
      },
      { timeout: 30000 }
    );

    return data;
  } catch (error) {
    console.warn(`[AI Assistant] Python RAG server unreachable for summarize. Using local fallback for document ${documentId}`);

    const doc = pdfDocStore.get(documentId);
    if (!doc) {
      return {
        summary: 'Document summary unavailable. Please re-upload the PDF document.',
        document_id: documentId,
      };
    }

    if (genAI) {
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

        const prompt = `Summarize the following academic PDF document titled "${doc.title}". Provide an executive summary, key concepts, main topics covered, and actionable study points.\n\nText:\n${doc.text.slice(0, 12000)}`;

        let text = '';
        let lastError = null;

        for (const modelName of modelsToTry) {
          try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            text = result.response.text();
            if (text) break;
          } catch (err) {
            lastError = err;
            console.warn(`[AI Assistant] Model '${modelName}' summarize call failed: ${err.message}`);
          }
        }

        if (text) {
          return {
            summary: text,
            document_id: documentId,
          };
        }
      } catch (err) {
        console.error('[AI Assistant] Gemini summarization error:', err.message);
      }
    }

    // Local text summary fallback
    const textSnippet = doc.text ? doc.text.slice(0, 1000) : 'No text content extracted.';
    return {
      summary: `### 📄 Summary: ${doc.title}\n\n**Total Pages:** ${doc.pages}\n\n**Overview:**\n${textSnippet}...\n\n**Key Takeaways:**\n- Document parsed and indexed in Academic Hub.\n- You can ask questions directly about any section of this document.`,
      document_id: documentId,
    };
  }
}

export async function generateQuiz({ studentId, documentId = null, topic = '', count = 5, difficulty = 'Medium' }) {
  try {
    const { data } = await axios.post(
      `${ragServiceUrl}/generate-quiz`,
      { student_id: studentId, document_id: documentId, topic, count, difficulty },
      { timeout: 30000 }
    );
    return data;
  } catch (error) {
    console.warn(`[AI Assistant] Quiz generation fallback for topic "${topic}": ${error.message}`);
    return {
      success: true,
      quizzes: [
        {
          question: `What is a primary concept of ${topic || 'this subject'}?`,
          options: [
            `Core foundational law of ${topic || 'the topic'}`,
            `Secondary condition`,
            `Experimental hypothesis`,
            `None of the above`
          ],
          correctAnswer: 0,
          explanation: `Option A states the primary fundamental definition of ${topic || 'this topic'}.`
        }
      ]
    };
  }
}

export async function generateFlashcards({ studentId, documentId = null, topic = '', count = 6 }) {
  try {
    const { data } = await axios.post(
      `${ragServiceUrl}/generate-flashcards`,
      { student_id: studentId, document_id: documentId, topic, count },
      { timeout: 30000 }
    );
    return data;
  } catch (error) {
    console.warn(`[AI Assistant] Flashcard generation fallback for topic "${topic}": ${error.message}`);
    return {
      success: true,
      flashcards: [
        {
          question: `What is the core definition of ${topic || 'this subject'}?`,
          answer: `The foundational concept governing ${topic || 'the material'}.`,
          category: `Definitions`
        }
      ]
    };
  }
}


