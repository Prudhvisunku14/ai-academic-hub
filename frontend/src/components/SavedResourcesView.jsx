import React, { useState, useMemo } from 'react';
import {
  Bookmark, Search, Grid, List, Pin, Trash2, Download,
  FileText, Calendar, Tag, ChevronRight,
} from 'lucide-react';
import { getAll, remove, togglePin, rename, exportAsMarkdown, search } from '../lib/savedResources';
import AIResponseContainer from './ai/AIResponseContainer';

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '';
  }
}

function SavedResourceCard({ item, view, onDelete, onPin, onRename, onPreview }) {
  const [renaming, setRenaming] = useState(false);
  const [nameVal, setNameVal] = useState(item.title);

  const commitRename = () => {
    onRename(item.id, nameVal.trim() || item.title);
    setRenaming(false);
  };

  if (view === 'list') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 hover:shadow-sm transition-shadow">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30">
          <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{item.title}</p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{item.question}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => onPin(item.id)} className={`rounded-lg p-1.5 transition-colors ${item.pinned ? 'text-amber-500' : 'text-slate-300 hover:text-slate-500'}`} aria-label="Pin">
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onPreview(item)} className="rounded-lg p-1.5 text-slate-300 hover:text-blue-600 transition-colors" aria-label="Preview">
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => onDelete(item.id)} className="rounded-lg p-1.5 text-slate-300 hover:text-rose-500 transition-colors" aria-label="Delete">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
      <div className="px-4 pt-4 pb-3 space-y-2">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {item.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-amber-500 fill-amber-500" />}
            {renaming ? (
              <input
                autoFocus
                value={nameVal}
                onChange={(e) => setNameVal(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => e.key === 'Enter' && commitRename()}
                className="flex-1 rounded-lg border border-blue-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-400/20"
              />
            ) : (
              <button
                type="button"
                onDoubleClick={() => setRenaming(true)}
                className="text-xs font-semibold text-slate-800 dark:text-slate-200 text-left line-clamp-1 hover:text-blue-600 transition-colors"
              >
                {item.title}
              </button>
            )}
          </div>
          <div className="flex gap-0.5 shrink-0">
            <button type="button" onClick={() => onPin(item.id)} className={`rounded-lg p-1.5 transition-colors ${item.pinned ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'}`}>
              <Pin className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onDelete(item.id)} className="rounded-lg p-1.5 text-slate-300 hover:text-rose-500 transition-colors">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Question */}
        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 italic">"{item.question}"</p>

        {/* Preview */}
        <p className="text-[11px] text-slate-400 dark:text-slate-500 line-clamp-3">{item.answer?.slice(0, 180)}</p>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-slate-50 dark:border-slate-700 px-4 py-2.5">
        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <Calendar className="h-3 w-3" />
          {formatDate(item.createdAt)}
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => {
              const md = exportAsMarkdown(item);
              const blob = new Blob([md], { type: 'text/markdown' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${item.title}.md`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 transition-colors flex items-center gap-1"
          >
            <Download className="h-3 w-3" />
            Export
          </button>
          <button
            type="button"
            onClick={() => onPreview(item)}
            className="rounded-lg px-2 py-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors flex items-center gap-1"
          >
            View
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

function PreviewModal({ item, onClose }) {
  if (!item) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-4 rounded-t-3xl">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white truncate">{item.title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 dark:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
          >
            Close
          </button>
        </div>
        <div className="p-5">
          <AIResponseContainer answer={item.answer} citations={[]} />
        </div>
      </div>
    </div>
  );
}

export default function SavedResourcesView() {
  const [query, setQuery] = useState('');
  const [view, setView] = useState('grid'); // 'grid' | 'list'
  const [items, setItems] = useState(() => getAll());
  const [preview, setPreview] = useState(null);

  const refresh = () => setItems(getAll());

  const filtered = useMemo(() => {
    const results = search(query);
    return [...results].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  }, [query, items]);

  const handleDelete = (id) => { remove(id); refresh(); };
  const handlePin = (id) => { togglePin(id); refresh(); };
  const handleRename = (id, newTitle) => { rename(id, newTitle); refresh(); };

  return (
    <div className="space-y-4 px-4 pb-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md">
            <Bookmark className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-bold">Saved Resources</h2>
            <p className="text-[11px] text-orange-100">{items.length} saved response{items.length !== 1 ? 's' : ''}</p>
          </div>
        </div>
      </div>

      {/* Search & View Controls */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search saved responses…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 pl-9 pr-3 text-xs font-medium text-slate-800 dark:text-slate-200 placeholder:text-slate-400 shadow-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-all"
          />
        </div>
        <button
          type="button"
          onClick={() => setView('grid')}
          className={`rounded-xl p-2.5 border transition-colors ${view === 'grid' ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-700 text-blue-600 dark:text-blue-400' : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-400 hover:text-slate-700'}`}
          aria-label="Grid view"
        >
          <Grid className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setView('list')}
          className={`rounded-xl p-2.5 border transition-colors ${view === 'list' ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-700 text-blue-600 dark:text-blue-400' : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-400 hover:text-slate-700'}`}
          aria-label="List view"
        >
          <List className="h-4 w-4" />
        </button>
      </div>

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-12">
          <Bookmark className="h-8 w-8 text-slate-200 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-400 dark:text-slate-500">No saved responses yet</p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">Use the ⭐ Save button on any AI response to save it here.</p>
        </div>
      )}

      {/* Items */}
      {view === 'grid' ? (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map((item) => (
            <SavedResourceCard
              key={item.id}
              item={item}
              view="grid"
              onDelete={handleDelete}
              onPin={handlePin}
              onRename={handleRename}
              onPreview={setPreview}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => (
            <SavedResourceCard
              key={item.id}
              item={item}
              view="list"
              onDelete={handleDelete}
              onPin={handlePin}
              onRename={handleRename}
              onPreview={setPreview}
            />
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {preview && <PreviewModal item={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
