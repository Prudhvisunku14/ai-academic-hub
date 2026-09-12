import React from 'react';
import { ExternalLink, SearchCheck, HelpCircle } from 'lucide-react';

export default function AISearchResults({ result, loading, hasSearched }) {
  if (loading) {
    return (
      <section className="mx-4 rounded-[20px] border border-slate-100 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)]">
        <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
        <div className="mt-4 space-y-3">
          {[...Array(2)].map((_, index) => (
            <div key={index} className="rounded-xl border border-slate-100 p-4">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              <div className="mt-3 h-3 w-full animate-pulse rounded bg-slate-100" />
              <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!hasSearched) {
    return null;
  }

  if (!result || !result.results || result.results.length === 0) {
    return (
      <section className="mx-4 rounded-[20px] border border-dashed border-slate-200 bg-white p-6 text-center shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)]">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 text-blue-600 border border-slate-100">
          <SearchCheck className="h-5 w-5" />
        </div>
        <h3 className="mt-3.5 text-sm font-bold tracking-tight text-slate-800">
          {result?.error ? 'AI Search Unavailable' : 'No Strong Match Found'}
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {result?.error
            ? result.error
            : 'Try refining your query or saving more resources related to this topic.'}
        </p>
      </section>
    );
  }

  return (
    <section className="mx-4 rounded-[20px] border border-slate-100 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)] space-y-4">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">AI Interpretation</p>
        <h3 className="mt-1 text-sm font-bold tracking-tight text-slate-800">“{result.query_intent}”</h3>
        {result.fallback && (
          <p className="mt-2 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
            AI ranking unavailable — showing best keyword matches from your library instead.
          </p>
        )}
      </div>

      <div className="space-y-3">
        {result.results.map((item) => (
          <article
            key={`${item.title}-${item.url}`}
            className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition-colors hover:bg-slate-50"
          >
            <div>
              <h4 className="text-xs font-bold leading-snug text-slate-900">{item.title}</h4>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{item.reason}</p>
            </div>
            
            <div className="mt-3 flex justify-end">
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-blue-50 px-3 text-[10px] font-bold text-blue-600 hover:bg-blue-100 transition-colors"
              >
                <span>Go to Resource</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
