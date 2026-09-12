import React from 'react';
import { Copy, RotateCcw, ThumbsUp, ThumbsDown, Bookmark, Download } from 'lucide-react';

export function ResponseToolbar({ onCopy, onReset, onSave, onExport, isSaved }) {
  const [copied, setCopied] = React.useState(false);
  const [liked, setLiked] = React.useState(null); // null | 'up' | 'down'

  const handleCopy = () => {
    onCopy?.();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
      <div className="flex items-center gap-1">
        {/* Thumbs */}
        <button
          type="button"
          onClick={() => setLiked(liked === 'up' ? null : 'up')}
          className={`rounded-lg p-1.5 transition-colors ${liked === 'up' ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300'}`}
          aria-label="Helpful"
        >
          <ThumbsUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setLiked(liked === 'down' ? null : 'down')}
          className={`rounded-lg p-1.5 transition-colors ${liked === 'down' ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400' : 'text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300'}`}
          aria-label="Not helpful"
        >
          <ThumbsDown className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-1">
        {/* Save */}
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${isSaved ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300'}`}
            aria-label="Save response"
          >
            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-amber-500' : ''}`} />
            {isSaved ? 'Saved' : 'Save'}
          </button>
        )}

        {/* Export */}
        {onExport && (
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
            aria-label="Export response"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
        )}

        {/* Copy */}
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          aria-label="Copy response"
        >
          <Copy className="h-3.5 w-3.5" />
          {copied ? 'Copied!' : 'Copy'}
        </button>

        {/* Reset */}
        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          aria-label="Start new question"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          New
        </button>
      </div>
    </div>
  );
}

export function LoadingSkeleton() {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Generating response">
      {[80, 100, 60, 90, 50].map((w, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-3"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-slate-700" />
            <div className={`h-3.5 rounded-full bg-slate-100 dark:bg-slate-700`} style={{ width: `${w}px` }} />
          </div>
          {i < 3 && (
            <div className="space-y-2 pl-11">
              <div className="h-2.5 w-full rounded-full bg-slate-50 dark:bg-slate-700/60" />
              <div className="h-2.5 w-4/5 rounded-full bg-slate-50 dark:bg-slate-700/60" />
              {i === 0 && <div className="h-2.5 w-3/5 rounded-full bg-slate-50 dark:bg-slate-700/60" />}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function ErrorBanner({ message }) {
  return (
    <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-4 py-3">
      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{message}</p>
    </div>
  );
}
