import React, { useState, useRef } from 'react';
import {
  Sparkles,
  BrainCircuit,
  Zap,
  HelpCircle,
  GraduationCap,
  Copy,
  Check,
  AlertTriangle,
  Info,
  BookOpen,
  Lightbulb,
  ListChecks,
  ExternalLink,
  Search,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { aiApi } from '../../lib/api';

// ─── Prompt suggestions ───────────────────────────────────────────────────────
const PROMPT_SUGGESTIONS = [
  'Summarize Operating Systems',
  'Explain React Hooks',
  'Summarize my AI notes',
  'Give me interview tips',
  'What DSA topics do I have?',
  'Summarize my DBMS resources',
  'Explain Web Development concepts',
];

// ─── Category badge colour map ────────────────────────────────────────────────
const CATEGORY_COLORS = {
  GitHub:        'bg-slate-800 text-slate-100',
  LinkedIn:      'bg-blue-700 text-white',
  GeeksforGeeks: 'bg-green-700 text-white',
  YouTube:       'bg-red-600 text-white',
  LeetCode:      'bg-orange-500 text-white',
  Notes:         'bg-purple-600 text-white',
  Documentation: 'bg-teal-600 text-white',
  'Blog/Article':'bg-amber-600 text-white',
  Other:         'bg-slate-500 text-white',
};

const categoryBadge = (cat) =>
  CATEGORY_COLORS[cat] || 'bg-slate-500 text-white';

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeading({ icon: Icon, label, colour = 'text-slate-500' }) {
  return (
    <div className={`flex items-center gap-1.5 ${colour}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="text-[10px] font-black uppercase tracking-widest">{label}</span>
    </div>
  );
}

function BulletList({ items, colour = 'text-slate-700' }) {
  return (
    <ul className="space-y-1.5 pl-1">
      {items.map((item, i) => (
        <li key={i} className={`flex items-start gap-2 text-[12px] leading-relaxed ${colour}`}>
          <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function SourceCard({ source }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 hover:bg-blue-50 hover:border-blue-200 transition-all group"
    >
      <div className="min-w-0">
        <p className="text-[12px] font-bold text-slate-900 truncate group-hover:text-blue-700">
          {source.title}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          <span className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${categoryBadge(source.category)}`}>
            {source.category}
          </span>
          {(source.tags || []).slice(0, 3).map((t) => (
            <span key={t} className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
              #{t}
            </span>
          ))}
        </div>
      </div>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-600" />
    </a>
  );
}

function GeminiError({ message, sources, onClear }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100">
          <AlertTriangle className="h-5 w-5 text-rose-600" />
        </div>
        <div>
          <p className="text-xs font-bold text-rose-900">AI Engine Unavailable</p>
          <p className="text-[11px] text-rose-700 mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>
      {sources && sources.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500">Matched Resources (Browse manually)</p>
          {sources.map((src) => <SourceCard key={src.id} source={src} />)}
        </div>
      )}
      <button
        onClick={onClear}
        className="flex items-center gap-1.5 rounded-xl bg-rose-100 px-3 py-2 text-[11px] font-bold text-rose-800 hover:bg-rose-200 transition-colors"
      >
        <RotateCcw className="h-3 w-3" />
        Try another query
      </button>
    </div>
  );
}

function NoResourcesFound({ message, onUseGeneral, onClear }) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
        </div>
        <div>
          <p className="text-xs font-bold text-amber-900">No Matching Resources Found</p>
          <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <button
          onClick={onClear}
          className="flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-2 text-[11px] font-bold text-amber-800 hover:bg-amber-200 transition-colors"
        >
          <RotateCcw className="h-3 w-3" />
          Try another query
        </button>
        <button
          onClick={onUseGeneral}
          className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-blue-700 transition-colors"
        >
          <Sparkles className="h-3 w-3" />
          Answer with general AI
        </button>
      </div>
    </div>
  );
}

function SummaryResult({ result, onCopy, copied, onClear }) {
  const [showSources, setShowSources] = useState(true);

  // Safely normalise new schema fields
  const summaryPoints      = Array.isArray(result.summaryPoints)      ? result.summaryPoints      : [];
  const keyConcepts        = Array.isArray(result.keyConcepts)        ? result.keyConcepts        : [];
  const detailedExplanation = result.detailedExplanation || '';
  const useCases           = Array.isArray(result.useCases)           ? result.useCases           : [];

  const fullText = [
    `🔍 ${result.intent}`,
    '',
    summaryPoints.length      ? `📘 Summary:\n${summaryPoints.map((p) => `• ${p}`).join('\n')}` : '',
    keyConcepts.length        ? `\n🧠 Key Concepts:\n${keyConcepts.map((c) => `• ${c}`).join('\n')}` : '',
    detailedExplanation       ? `\n📌 Detailed Explanation:\n${detailedExplanation}` : '',
    useCases.length           ? `\n🎯 Use Cases / Applications:\n${useCases.map((u) => `• ${u}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');

  return (
    <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden animate-fade-in">
      {/* Header strip */}
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <BrainCircuit className="h-4 w-4 shrink-0 text-blue-100" />
          <p className="text-[11px] font-bold text-white truncate">{result.intent}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onCopy(fullText)}
            className="flex items-center gap-1 rounded-lg bg-white/20 px-2 py-1 text-[10px] font-bold text-white hover:bg-white/30 transition-all"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied!' : 'Copy'}
          </button>
          <button
            onClick={onClear}
            className="flex items-center gap-1 rounded-lg bg-white/20 px-2 py-1 text-[10px] font-bold text-white hover:bg-white/30 transition-all"
          >
            <RotateCcw className="h-3 w-3" />
            New
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5">

        {/* 📘 Summary */}
        {summaryPoints.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-base">📘</span>
              <span className="text-[11px] font-black uppercase tracking-widest text-blue-600">Summary</span>
            </div>
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-3.5 space-y-2">
              {summaryPoints.map((point, i) => (
                <div key={i} className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-700">
                  <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  <span>{point}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 🧠 Key Concepts */}
        {keyConcepts.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-base">🧠</span>
              <span className="text-[11px] font-black uppercase tracking-widest text-indigo-600">Key Concepts</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {keyConcepts.map((concept, i) => (
                <span
                  key={i}
                  className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-semibold text-indigo-700 shadow-sm"
                >
                  {concept}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 📌 Detailed Explanation */}
        {detailedExplanation && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-base">📌</span>
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-600">Detailed Explanation</span>
            </div>
            <div className="rounded-xl bg-amber-50/50 border border-amber-100 p-3.5 text-[12px] leading-relaxed text-slate-700 whitespace-pre-wrap">
              {detailedExplanation}
            </div>
          </div>
        )}

        {/* 🎯 Use Cases / Applications */}
        {useCases.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-base">🎯</span>
              <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600">Use Cases / Applications</span>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3.5 space-y-2">
              {useCases.map((useCase, i) => (
                <div key={i} className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-700">
                  <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>{useCase}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sources */}
        {result.sources && result.sources.length > 0 && (
          <div className="space-y-2 pt-1 border-t border-slate-100">
            <button
              onClick={() => setShowSources((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <SectionHeading
                icon={Search}
                label={`Sources Used (${result.sources.length})`}
                colour="text-slate-500"
              />
              {showSources
                ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
            </button>
            {showSources && (
              <div className="space-y-2">
                {result.sources.map((src) => (
                  <SourceCard key={src.id} source={src} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Study tool generators (flashcards / quiz / interview) ────────────────────
function generateStudyTool(toolType, resources) {
  if (toolType === 'flashcards') {
    return {
      type: 'flashcards',
      cards: resources.slice(0, 5).map((r, i) => ({
        id: i,
        q: `Key Concept in "${r.title}":`,
        a: r.description || `Core topics in ${r.category}: ${(r.tags || []).join(', ') || 'General concepts'}`,
      })),
    };
  }
  if (toolType === 'quiz') {
    return {
      type: 'quiz',
      items: resources.slice(0, 4).map((r, i) => ({
        id: i,
        question: `What is the primary topic covered in "${r.title}"?`,
        options: [r.uiCategory || r.category, 'General Knowledge', 'Database Systems', 'Other'],
        correct: 0,
      })),
    };
  }
  if (toolType === 'interview') {
    const topics = [...new Set(resources.map((r) => r.uiCategory || r.category))].slice(0, 4);
    return {
      type: 'interview',
      questions: [
        ...topics.map((t) => `Explain the core concepts you studied in ${t}.`),
        'How would you apply the knowledge from your saved resources in a real project?',
        'What are the most important data structures and algorithms from your DSA resources?',
        'Walk me through a project idea inspired by your saved GitHub repositories.',
      ].slice(0, 6),
    };
  }
  return null;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AIStudyAssistant({ resources }) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);   // structured summary result
  const [toolResult, setToolResult] = useState(null); // flashcards / quiz / interview
  const [copied, setCopied] = useState(false);
  const [generalQuery, setGeneralQuery] = useState('');
  const inputRef = useRef(null);

  const resetAll = () => {
    setResponse(null);
    setToolResult(null);
    setQuery('');
    setGeneralQuery('');
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const handleAsk = async (userQuery) => {
    const text = (userQuery || query).trim();
    if (!text || text.length < 3) return;

    setLoading(true);
    setResponse(null);
    setToolResult(null);

    try {
      const apiRes = await aiApi.summarize(text);
      if (apiRes?.data) {
        setResponse(apiRes.data);
      }
    } catch (err) {
      // Local keyword fallback when backend is down
      const lowerQ = text.toLowerCase();
      const matched = resources.filter((r) =>
        [r.title, r.description, r.category, r.uiCategory, ...(r.tags || [])]
          .join(' ').toLowerCase().includes(lowerQ)
      );
      setResponse({
        intent: `Search for "${text}"`,
        found: matched.length > 0,
        noResourcesMessage: matched.length === 0
          ? `No saved resources matched "${text}". Try adding relevant resources first.`
          : null,
        summaryPoints: matched.length > 0
          ? matched.slice(0, 5).map((r) => `📖 ${r.title}: ${r.description || r.uiCategory || r.category}`)
          : [],
        keyConcepts: [...new Set(matched.flatMap((r) => r.tags || []))].slice(0, 6),
        detailedExplanation: matched.length > 0
          ? 'Running in offline mode — connect backend for full AI teacher-like explanations.'
          : '',
        useCases: matched.length > 0
          ? ['Reviewing offline cache of saved resources.']
          : [],
        sources: matched.slice(0, 5).map((r, i) => ({
          id: i + 1,
          title: r.title,
          url: r.link || r.url || '#',
          category: r.uiCategory || r.category,
          tags: r.tags || [],
        })),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGeneralAI = async () => {
    const text = generalQuery || query;
    if (!text) return;
    setLoading(true);
    setResponse(null);
    // Ask with a prefix that the AI can use general knowledge
    try {
      const apiRes = await aiApi.summarize(`[general knowledge] ${text}`);
      if (apiRes?.data) setResponse({ ...apiRes.data, isGeneral: true });
    } catch {
      setResponse({
        intent: text,
        found: true,
        isGeneral: true,
        summaryPoints: [`This is an AI-generated response using general knowledge since no saved resources were found for "${text}".`],
        keyConcepts: [],
        detailedExplanation: 'To get specific context-aware explanations, please add resources related to this topic to your collections.',
        useCases: ['Use this assistant to learn about general concepts, or search for resources.'],
        sources: [],
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStudyTool = (toolType) => {
    setResponse(null);
    const result = generateStudyTool(toolType, resources);
    setToolResult(result);
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4 px-4 pb-6">

      {/* ── Header Banner ─────────────────────────────────────────── */}
      <div className="rounded-[24px] bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-5 text-white shadow-lg space-y-3">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md">
            <BrainCircuit className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-bold tracking-tight">AI Study Assistant</h2>
            <p className="text-[11px] text-blue-100">
              Context-aware answers from <span className="font-bold text-white">your</span> saved resources only
            </p>
          </div>
        </div>

        {/* Prompt chips */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {PROMPT_SUGGESTIONS.map((prompt) => (
            <button
              key={prompt}
              onClick={() => { setQuery(prompt); handleAsk(prompt); }}
              className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm border border-white/20 hover:bg-white/25 transition-all"
            >
              ✨ {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* ── Search Input ───────────────────────────────────────────── */}
      <form
        onSubmit={(e) => { e.preventDefault(); handleAsk(); }}
        className="relative"
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask anything about your resources… e.g. &ldquo;Summarize my OS notes&rdquo;"
          className="h-14 w-full rounded-2xl border border-slate-200 bg-white pl-4 pr-14 text-xs font-medium text-slate-800 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
        />
        <button
          type="submit"
          disabled={loading || query.trim().length < 3}
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm hover:bg-blue-700 disabled:opacity-40 transition-all"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </form>

      {/* ── Study Tool Buttons ─────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { type: 'flashcards', icon: Zap, label: 'Flashcards', colour: 'text-amber-500' },
          { type: 'quiz',       icon: HelpCircle, label: 'Quiz', colour: 'text-indigo-500' },
          { type: 'interview',  icon: GraduationCap, label: 'Interview', colour: 'text-emerald-500' },
        ].map(({ type, icon: Icon, label, colour }) => (
          <button
            key={type}
            onClick={() => handleStudyTool(type)}
            className="flex flex-col items-center justify-center gap-1 p-3 rounded-2xl border border-slate-100 bg-white shadow-sm hover:border-blue-200 hover:shadow-md transition-all group"
          >
            <Icon className={`h-5 w-5 ${colour} group-hover:scale-110 transition-transform`} />
            <span className="text-[11px] font-bold text-slate-800">{label}</span>
          </button>
        ))}
      </div>

      {/* ── Loading State ──────────────────────────────────────────── */}
      {loading && (
        <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center space-y-3">
          <div className="relative mx-auto h-10 w-10">
            <Sparkles className="h-10 w-10 text-blue-400 animate-spin" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-700">Retrieving your resources…</p>
            <p className="text-[11px] text-slate-400 mt-0.5">AI is analysing only your relevant saved materials</p>
          </div>
        </div>
      )}

      {/* ── Summary Result ─────────────────────────────────────────── */}
      {!loading && response && response.found && (
        <SummaryResult
          result={response}
          onCopy={copyToClipboard}
          copied={copied}
          onClear={resetAll}
        />
      )}

      {/* ── Gemini API Error ────────────────────────────────────────── */}
      {!loading && response && !response.found && response.geminiUnavailable && (
        <GeminiError
          message={response.noResourcesMessage}
          sources={response.sources}
          onClear={resetAll}
        />
      )}

      {/* ── No Resources Found ─────────────────────────────────────── */}
      {!loading && response && !response.found && !response.geminiUnavailable && (
        <NoResourcesFound
          message={response.noResourcesMessage}
          onClear={resetAll}
          onUseGeneral={() => {
            setGeneralQuery(query);
            handleGeneralAI();
          }}
        />
      )}

      {/* ── Flashcards ─────────────────────────────────────────────── */}
      {!loading && toolResult?.type === 'flashcards' && (
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-3">
          <SectionHeading icon={Zap} label="Study Flashcards" colour="text-amber-600" />
          <div className="space-y-2.5">
            {toolResult.cards.map((card) => (
              <div key={card.id} className="rounded-xl border border-amber-100 bg-amber-50 p-3.5 space-y-1.5">
                <p className="text-[12px] font-bold text-amber-800">{card.q}</p>
                <p className="text-[12px] text-slate-700 leading-relaxed">{card.a}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Quiz ───────────────────────────────────────────────────── */}
      {!loading && toolResult?.type === 'quiz' && (
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-3">
          <SectionHeading icon={HelpCircle} label="Self-Assessment Quiz" colour="text-indigo-600" />
          <div className="space-y-3">
            {toolResult.items.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <p className="text-[12px] font-bold text-slate-900">{item.question}</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {item.options.map((opt, i) => (
                    <div
                      key={opt}
                      className={`rounded-lg p-2 text-[11px] font-semibold border ${
                        i === item.correct
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {i === item.correct && '✓ '}{opt}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Interview Questions ─────────────────────────────────────── */}
      {!loading && toolResult?.type === 'interview' && (
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <SectionHeading icon={GraduationCap} label="Interview Questions" colour="text-emerald-600" />
            <button
              onClick={() => copyToClipboard(toolResult.questions.join('\n'))}
              className="flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:underline"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied!' : 'Copy All'}
            </button>
          </div>
          <div className="space-y-2">
            {toolResult.questions.map((q, i) => (
              <div key={i} className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[9px] font-black text-emerald-700">
                  {i + 1}
                </span>
                <p className="text-[12px] font-medium text-slate-800">{q}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
