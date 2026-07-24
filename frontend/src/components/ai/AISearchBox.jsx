import React from 'react';
import { Sparkles, Wand2 } from 'lucide-react';

const SUGGESTIONS = [
  'Revise React hooks quickly',
  'Best DSA interview prep',
  'NodeJS architecture patterns',
  'System design docs'
];

export default function AISearchBox({ query, onQueryChange, onSubmit, loading }) {
  const handleSuggestionClick = (suggestion) => {
    onQueryChange(suggestion);
  };

  return (
    <section className="mx-4 rounded-[20px] border border-slate-100 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)]">
      {/* Header Accent */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-bold tracking-tight text-slate-800">Smart AI Assistant</h3>
          <p className="text-[10px] font-medium text-slate-400">Search and summarize your saved library</p>
        </div>
      </div>

      {/* Chat-Style Input Form */}
      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-2">
        <div className="relative flex items-center">
          <input
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="What do you want to learn or find?"
            className="h-12 w-full rounded-full border border-slate-200 bg-slate-50 pl-5 pr-28 text-xs text-slate-800 outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="absolute right-1.5 top-1.5 flex h-9 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{loading ? 'Thinking…' : 'Ask'}</span>
          </button>
        </div>
      </form>

      {/* Suggested Prompts Chips */}
      <div className="mt-3.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">Suggestions</p>
        <div className="scrollbar-none -mx-2 flex overflow-x-auto gap-2 px-2 py-1.5">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => handleSuggestionClick(suggestion)}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-slate-100 bg-slate-50/50 px-3 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            >
              “{suggestion}”
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
