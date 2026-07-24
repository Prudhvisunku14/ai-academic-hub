import React from 'react';
import { Search, X, Tag, Filter } from 'lucide-react';
import { CATEGORIES } from '../lib/constants';

export default function FilterBar({
  searchValue,
  selectedCategory,
  tagValue,
  fileTypeFilter = 'All',
  onSearchChange,
  onCategoryChange,
  onTagChange,
  onFileTypeChange,
  onClear,
}) {
  const fileTypes = ['All', 'PDFs & Docs', 'GitHub Repos', 'Links', 'Articles'];

  return (
    <section className="space-y-3 px-4">
      {/* 1. Fully Rounded Search Bar */}
      <div className="relative flex items-center">
        <div className="pointer-events-none absolute left-4 flex items-center text-slate-400">
          <Search className="h-4 w-4" />
        </div>
        <input
          type="text"
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search titles, descriptions, tags, PDF contents..."
          className="h-12 w-full rounded-full border border-slate-200 bg-white pl-11 pr-11 text-xs text-slate-800 outline-none shadow-sm transition-all duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 2. Horizontal Scrollable Category Filter Chips */}
      <div>
        <div className="flex items-center justify-between px-1 mb-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Platform / Category</p>
          {(searchValue || selectedCategory !== 'All' || tagValue || fileTypeFilter !== 'All') && (
            <button
              onClick={onClear}
              className="text-[10px] font-bold text-blue-600 hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="no-scrollbar -mx-4 flex overflow-x-auto gap-1.5 px-4 py-1">
          <button
            type="button"
            onClick={() => onCategoryChange('All')}
            className={`inline-flex h-8 shrink-0 items-center justify-center rounded-full px-3.5 text-xs font-semibold tracking-wide transition-all ${
              selectedCategory === 'All'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Platforms
          </button>

          {CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => onCategoryChange(category)}
                className={`inline-flex h-8 shrink-0 items-center justify-center rounded-full px-3 text-xs font-semibold tracking-wide transition-all ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Tag Filter Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex flex-1 items-center">
          <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
            <Tag className="h-3.5 w-3.5" />
          </div>
          <input
            type="text"
            value={tagValue}
            onChange={(event) => onTagChange(event.target.value)}
            placeholder="Filter by topic tag (e.g. react, os)..."
            className="h-9 w-full rounded-full border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-700 outline-none focus:border-blue-500 shadow-sm"
          />
          {tagValue && (
            <button
              type="button"
              onClick={() => onTagChange('')}
              className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
