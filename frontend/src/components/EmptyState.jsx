import React from 'react';
import { BookOpenText, Plus } from 'lucide-react';

export default function EmptyState({ hasResources, onCreate }) {
  return (
    <div className="rounded-[20px] border border-dashed border-slate-200 bg-white px-6 py-10 text-center shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-50 text-blue-600 border border-slate-100 shadow-sm animate-bounce">
        <BookOpenText className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-sm font-bold tracking-tight text-slate-800">
        {hasResources ? 'No matches for these filters' : 'No saved resources yet'}
      </h3>
      <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
        {hasResources
          ? 'Try adjusting your search queries, changing the category filters, or clearing the tags filter.'
          : 'Start building your personal study stack with repositories, articles, notes, and tutorials.'}
      </p>
      {!hasResources && (
        <button
          type="button"
          onClick={onCreate}
          className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-full bg-blue-600 px-5 text-xs font-semibold text-white shadow-sm shadow-blue-500/10 hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Add your first resource</span>
        </button>
      )}
    </div>
  );
}
