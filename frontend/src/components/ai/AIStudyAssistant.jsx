import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  BrainCircuit, Sparkles, Send, Bookmark, BookmarkCheck, ChevronRight,
  BookOpen, HelpCircle, Layers, CheckCircle2, RotateCcw, FileText, Download, Award
} from 'lucide-react';
import { aiApi, uploadApi } from '../../lib/api';
import { getTemplate } from './templates';
import { save as saveResponse, exportAsMarkdown } from '../../lib/savedResources';
import AIResponseContainer from './AIResponseContainer';
import FileDropzone from './FileDropzone';
import TemplatePicker from './TemplatePicker';
import { ResponseToolbar, LoadingSkeleton, ErrorBanner } from './UIExtras';

const STATUS_STYLES = {
  grounded: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  general: 'bg-amber-50 text-amber-800 border-amber-200',
  notfound: 'bg-slate-100 text-slate-600 border-slate-200',
};

/** Makes the provenance of every answer explicit: grounded, general-AI, or not found. */
function AnswerBadge({ meta }) {
  if (!meta) return null;
  let kind = 'grounded';
  let text = meta.mode === 'library_grounded' ? 'From your library documents' : 'From your document';
  if (meta.mode === 'general_ai') {
    kind = 'general';
    text = meta.label || 'General AI answer — not based on your uploaded documents.';
  } else if (meta.status === 'not_found') {
    kind = 'notfound';
    text = 'No supporting passage found in your document(s)';
  }
  return (
    <div className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${STATUS_STYLES[kind]}`} data-testid="answer-badge" data-kind={kind}>
      {text}
      {meta.fallback_used && <span className="rounded bg-rose-100 px-1 text-rose-700">fallback used</span>}
    </div>
  );
}

function ChatMessage({ message, onSaveResponse }) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-blue-600 px-4 py-3 text-sm text-white shadow-sm">
          <p className="leading-relaxed">{message.content}</p>
          <p className="mt-1 text-[9px] text-blue-200">{message.time}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 shadow-sm">
          <BrainCircuit className="h-3.5 w-3.5 text-white" />
        </div>
        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
          AI Study Assistant · {message.time}
        </span>
      </div>

      <AnswerBadge meta={message.meta} />
      <AIResponseContainer
        answer={message.content}
        citations={message.citations}
      />

      <ResponseToolbar
        onCopy={() => navigator.clipboard.writeText(message.content).catch(() => {})}
        onReset={message.onReset}
        onSave={() => onSaveResponse(message)}
        onExport={() => {
          const md = exportAsMarkdown({ title: message.question || 'AI Response', question: message.question || '', answer: message.content, createdAt: new Date().toISOString() });
          const blob = new Blob([md], { type: 'text/markdown' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'ai-response.md';
          a.click();
          URL.revokeObjectURL(url);
        }}
        isSaved={message.saved}
      />
    </div>
  );
}

export default function AIStudyAssistant() {
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'summary' | 'quiz' | 'flashcards'
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadedDocument, setUploadedDocument] = useState(null);
  const [error, setError] = useState('');
  const [generalMode, setGeneralMode] = useState(false);
  const [templateId, setTemplateId] = useState('default');
  const messagesEndRef = useRef(null);

  // Summary State
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Quiz State
  const [quizTopic, setQuizTopic] = useState('');
  const [quizCount, setQuizCount] = useState(5);
  const [quizDifficulty, setQuizDifficulty] = useState('Medium');
  const [quizzes, setQuizzes] = useState([]);
  const [quizNote, setQuizNote] = useState('');
  const [cardNote, setCardNote] = useState('');
  const [userAnswers, setUserAnswers] = useState({});
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Flashcards State
  const [cardTopic, setCardTopic] = useState('');
  const [flashcards, setFlashcards] = useState([]);
  const [cardsLoading, setCardsLoading] = useState(false);
  const [flippedCards, setFlippedCards] = useState({});
  const [completedCards, setCompletedCards] = useState({});

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (activeTab === 'chat') scrollToBottom();
  }, [messages, loading, activeTab, scrollToBottom]);

  const addMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, {
      id: crypto.randomUUID(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      saved: false,
      ...msg,
    }]);
  }, []);

  const handleFile = useCallback(async (file) => {
    setUploading(true);
    setError('');
    try {
      const result = await uploadApi.uploadRagPdf(file, file.name.replace(/\.[^/.]+$/, ''));
      setUploadedDocument({ ...result, title: file.name });
    } catch (err) {
      setError(err.message || 'PDF upload failed');
    } finally {
      setUploading(false);
    }
  }, []);

  const handleSubmit = useCallback(async (e) => {
    e?.preventDefault();
    const question = query.trim();
    if (!question && !uploadedDocument?.document_id) return;

    const docId = uploadedDocument?.document_id || uploadedDocument?.documentId;
    const mode = generalMode && !docId ? 'general' : 'grounded';
    const displayQuestion = question || 'Summarize this document';
    const template = getTemplate(templateId);

    setLoading(true);
    setError('');
    setQuery('');

    addMessage({ role: 'user', content: displayQuestion });

    try {
      const result = await aiApi.queryRag(displayQuestion, docId || null, template.systemPromptHint, mode);
      const answerText = result.answer || result.message || '';
      const citations = result.citations || [];

      addMessage({
        role: 'assistant',
        content: answerText,
        citations,
        meta: { mode: result.mode, status: result.status, label: result.label, fallback_used: result.fallback_used, generation: result.generation },
        question: displayQuestion,
        documentId: docId,
        templateId,
      });
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }, [query, uploadedDocument, templateId, generalMode, addMessage]);

  const handleGenerateSummary = async () => {
    setSummaryLoading(true);
    setError('');
    const docId = uploadedDocument?.document_id || uploadedDocument?.documentId;
    if (!docId) { setError('Upload a PDF first — summaries, quizzes and flashcards are generated from your document.'); setSummaryLoading(false); return; }
    try {
      const res = await aiApi.summarizeRag(docId);
      setSummaryData(res);
    } catch (err) {
      setError(err.message || 'Failed to generate summary');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleGenerateQuiz = async () => {
    setQuizLoading(true);
    setQuizSubmitted(false);
    setUserAnswers({});
    setError('');
    const docId = uploadedDocument?.document_id || uploadedDocument?.documentId;
    if (!docId) { setError('Upload a PDF first — summaries, quizzes and flashcards are generated from your document.'); setQuizLoading(false); return; }
    try {
      const res = await aiApi.generateQuizRag(quizTopic, quizCount, quizDifficulty, docId);
      setQuizzes(res.quizzes || []);
      setQuizNote(res.status === 'partial' ? `Only ${res.returned} of ${res.requested} questions passed validation against your document.` : '');
    } catch (err) {
      setError(err.message || 'Failed to generate quiz');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    setCardsLoading(true);
    setFlippedCards({});
    setCompletedCards({});
    setError('');
    const docId = uploadedDocument?.document_id || uploadedDocument?.documentId;
    if (!docId) { setError('Upload a PDF first — summaries, quizzes and flashcards are generated from your document.'); setCardsLoading(false); return; }
    try {
      const res = await aiApi.generateFlashcardsRag(cardTopic, 6, docId);
      setFlashcards(res.flashcards || []);
      setCardNote(res.status === 'partial' ? `Only ${res.returned} of ${res.requested} flashcards passed validation against your document.` : '');
    } catch (err) {
      setError(err.message || 'Failed to generate flashcards');
    } finally {
      setCardsLoading(false);
    }
  };

  const handleSaveResponse = useCallback((msg) => {
    saveResponse({
      title: msg.question?.slice(0, 60) || 'AI Response',
      question: msg.question || '',
      answer: msg.content,
      documentId: msg.documentId,
      templateId: msg.templateId || 'default',
      createdAt: new Date().toISOString(),
    });
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, saved: true } : m)),
    );
  }, []);

  const handleReset = useCallback(() => {
    setMessages([]);
    setError('');
    setQuery('');
  }, []);

  const isEmpty = messages.length === 0 && !loading;

  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      {/* ── Header ───────────────────────────────────────── */}
      <div className="rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 p-5 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md">
              <BrainCircuit className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight">AI Academic Study Assistant</h2>
              <p className="text-[11px] text-blue-100">Upload notes, ask questions, generate summaries, quizzes & flashcards</p>
            </div>
          </div>
        </div>

        {/* ── 4 Navigation Tabs ────────────────────────────────────────── */}
        <div className="mt-4 -mx-1 flex items-center gap-2 overflow-x-auto border-t border-white/10 px-1 pt-3 pb-1">
          {[
            { id: 'chat', label: 'Ask AI Chat', icon: BrainCircuit },
            { id: 'summary', label: 'Summary Notes', icon: FileText },
            { id: 'quiz', label: 'Generate Quiz', icon: HelpCircle },
            { id: 'flashcards', label: 'Flashcards', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── File dropzone ─────────────────────────────────── */}
      <FileDropzone
        onFile={handleFile}
        uploadedDocument={uploadedDocument}
        uploading={uploading}
        onClear={() => { setUploadedDocument(null); setMessages([]); }}
      />

      {error && <ErrorBanner message={error} />}

      {/* ── TAB 1: CHAT ────────────────────────────────────────────── */}
      {activeTab === 'chat' && (
        <>
          {!uploadedDocument && (
            <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <input type="checkbox" checked={generalMode} onChange={(e) => setGeneralMode(e.target.checked)} data-testid="general-mode-toggle" />
              General AI mode — answer from general knowledge (not from my documents; clearly labelled)
            </label>
          )}
          <TemplatePicker selectedId={templateId} onSelect={setTemplateId} />

          {!isEmpty && (
            <div className="space-y-4">
              {messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={{ ...msg, onReset: handleReset }}
                  onSaveResponse={handleSaveResponse}
                />
              ))}
              {loading && <LoadingSkeleton />}
              <div ref={messagesEndRef} />
            </div>
          )}

          {isEmpty && (
            <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Suggested Questions</p>
              <div className="grid grid-cols-1 gap-2">
                {[
                  uploadedDocument ? 'Summarize this PDF document' : 'Explain Backpropagation algorithm step by step',
                  'What are key Data Structures & Algorithms concepts?',
                  'Summarize my saved study resources and notes',
                  'Explain operating system virtual memory paging',
                ].map((suggestion, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setQuery(suggestion)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 px-4 py-3 text-left text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-200 transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                      {suggestion}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={uploadedDocument ? 'Ask a question about this PDF...' : 'Ask any academic question or upload a document above...'}
              disabled={loading}
              className="h-14 w-full rounded-2xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 pl-4 pr-14 text-xs font-medium text-slate-800 dark:text-slate-200 placeholder:text-slate-400 shadow-sm outline-none focus:border-blue-400 transition-all"
            />
            <button
              type="submit"
              disabled={loading || (!query.trim() && !uploadedDocument?.document_id)}
              className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm hover:bg-blue-700 disabled:opacity-40 transition-all"
            >
              {loading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </>
      )}

      {/* ── TAB 2: SUMMARY ─────────────────────────────────────────── */}
      {activeTab === 'summary' && (
        <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Academic Summary Generator</h3>
              <p className="text-xs text-slate-500">Generates executive summary, detailed notes, and exam highlights.</p>
            </div>
            <button
              type="button"
              onClick={handleGenerateSummary}
              disabled={summaryLoading}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-all"
            >
              {summaryLoading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <FileText className="h-4 w-4" />}
              Generate Summary
            </button>
          </div>

          {summaryData && (
            <div className="space-y-4 pt-2">
              <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900/40 dark:bg-blue-950/20">
                <h4 className="text-xs font-bold text-blue-700 dark:text-blue-300">📌 Executive Short Summary</h4>
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{summaryData.short_summary}</p>
                {summaryData.coverage && !summaryData.coverage.complete && (
                  <p role="status" className="mt-2 rounded bg-amber-50 px-2 py-1 text-[10px] text-amber-800">Long document: this summary covers {summaryData.coverage.chunks_used} of {summaryData.coverage.chunks_total} sections.</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">📖 Detailed Subject Notes</h4>
                <ul className="mt-2 space-y-1.5 list-disc pl-4 text-xs text-slate-600 dark:text-slate-300">
                  {summaryData.detailed_notes?.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
                <h4 className="text-xs font-bold text-amber-700 dark:text-amber-300">🎯 High-Yield Exam Points</h4>
                <ul className="mt-2 space-y-1.5 list-decimal pl-4 text-xs text-amber-900 dark:text-amber-200 font-medium">
                  {summaryData.important_exam_points?.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: QUIZ ────────────────────────────────────────────── */}
      {activeTab === 'quiz' && (
        <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Dynamic Quiz Generator</h3>
              <p className="text-xs text-slate-500">Practice questions generated directly from your uploaded materials</p>
            </div>
            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={quizLoading}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-all"
            >
              {quizLoading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <HelpCircle className="h-4 w-4" />}
              Generate Quiz
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={quizTopic}
              onChange={(e) => setQuizTopic(e.target.value)}
              placeholder="Topic (e.g. Neural Networks)..."
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700 px-3 text-xs"
            />
            <select
              value={quizCount}
              onChange={(e) => setQuizCount(Number(e.target.value))}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700 px-3 text-xs"
            >
              <option value={5}>5 Questions</option>
              <option value={10}>10 Questions</option>
              <option value={20}>20 Questions</option>
            </select>
            <select
              value={quizDifficulty}
              onChange={(e) => setQuizDifficulty(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700 px-3 text-xs"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          {quizNote && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{quizNote}</p>}
          {quizzes.length > 0 && (
            <div className="space-y-4 pt-3">
              {quizzes.map((q, qIdx) => (
                <div key={qIdx} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{qIdx + 1}. {q.question}</p>
                  <div className="grid grid-cols-1 gap-2">
                    {q.options?.map((opt, optIdx) => {
                      const isSelected = userAnswers[qIdx] === optIdx;
                      const isCorrect = q.correctAnswer === optIdx;
                      let btnClass = 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700';

                      if (quizSubmitted) {
                        if (isCorrect) btnClass = 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold';
                        else if (isSelected) btnClass = 'border-rose-500 bg-rose-50 text-rose-800';
                      } else if (isSelected) {
                        btnClass = 'border-blue-500 bg-blue-50 text-blue-800 font-semibold';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() => setUserAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-left text-xs transition-all ${btnClass}`}
                        >
                          <span>{String.fromCharCode(65 + optIdx)}. {opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-3 text-[11px] text-slate-600 dark:text-slate-300">
                      💡 <strong>Explanation:</strong> {q.explanation}
                      {q.source?.page_number ? <span className="ml-1 text-slate-400">(p.{q.source.page_number})</span> : null}
                    </div>
                  )}
                </div>
              ))}

              {!quizSubmitted && (
                <button
                  type="button"
                  onClick={() => setQuizSubmitted(true)}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700 transition-all"
                >
                  Submit Quiz Answers
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: FLASHCARDS ───────────────────────────────────────── */}
      {activeTab === 'flashcards' && (
        <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Interactive Study Flashcards</h3>
              <p className="text-xs text-slate-500">Flip cards to reveal answers and track your revision progress</p>
            </div>
            <button
              type="button"
              onClick={handleGenerateFlashcards}
              disabled={cardsLoading}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-all"
            >
              {cardsLoading ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Layers className="h-4 w-4" />}
              Create Flashcards
            </button>
          </div>

          <input
            type="text"
            value={cardTopic}
            onChange={(e) => setCardTopic(e.target.value)}
            placeholder="Flashcard Topic (e.g. Overfitting, Sorting Algorithms)..."
            className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700 px-3 text-xs"
          />

          {cardNote && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{cardNote}</p>}
          {flashcards.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {flashcards.map((card, idx) => {
                const isFlipped = flippedCards[idx];
                const isCompleted = completedCards[idx];

                return (
                  <div
                    key={idx}
                    className={`relative flex min-h-[160px] flex-col justify-between rounded-xl border p-4 transition-all ${
                      isCompleted
                        ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40'
                    }`}
                  >
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                        {card.category || 'Flashcard'} #{idx + 1}
                      </span>
                      <p className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                        {isFlipped ? card.answer : card.question}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-200/60 pt-3 dark:border-slate-600/60">
                      <button
                        type="button"
                        onClick={() => setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        {isFlipped ? 'Show Question' : 'Flip to Answer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompletedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        className={`flex items-center gap-1 text-[11px] font-semibold ${
                          isCompleted ? 'text-emerald-600' : 'text-slate-400 hover:text-emerald-600'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isCompleted ? 'Completed' : 'Mark Done'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

