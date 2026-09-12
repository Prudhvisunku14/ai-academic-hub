import React, { useState } from 'react';
import {
  ExternalLink,
  PencilLine,
  Tag,
  Trash2,
  Bookmark,
  Share2,
  Check,
  Heart,
  FileText,
  Clock,
  BookOpen,
  Award,
  Sparkles
} from 'lucide-react';
import PlatformIcon from './PlatformIcon';
import { CATEGORY_COLORS } from '../lib/constants';

export default function ResourceCard({ resource, onEdit, onDelete, onViewDoc }) {
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [copied, setCopied] = useState(false);

  const displayCategory = resource.uiCategory || resource.category;

  const calculateReadingTime = () => {
    const text = `${resource.title} ${resource.description || ''} ${(resource.tags || []).join(' ')}`;
    const words = text.split(/\s+/).length;
    const minutes = Math.max(1, Math.ceil(words / 40));
    return `${minutes} min read`;
  };

  const handleShare = async (e) => {
    e.stopPropagation();
    try {
      if (navigator.share && resource.link && !resource.link.startsWith('https://local')) {
        await navigator.share({ title: resource.title, url: resource.link });
      } else {
        await navigator.clipboard.writeText(resource.link || resource.title);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  const toggleBookmark = (e) => {
    e.stopPropagation();
    setIsBookmarked(!isBookmarked);
  };

  const toggleFavorite = (e) => {
    e.stopPropagation();
    setIsFavorite(!isFavorite);
  };

  const getStatusBadgeStyles = (status) => {
    switch (status) {
      case 'In Progress':
        return 'bg-blue-50 text-blue-700 border-blue-100';
      case 'Completed':
        return 'bg-emerald-50 text-emerald-700 border-emerald-100';
      case 'Review Later':
        return 'bg-amber-50 text-amber-700 border-amber-100';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-100';
    }
  };

  return (
    <article
      onClick={() => onViewDoc && onViewDoc(resource)}
      className="group relative flex flex-col justify-between rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(148,163,184,0.08)] transition-all duration-300 hover:-translate-y-1 hover:border-blue-100 hover:shadow-[0_8px_30px_-6px_rgba(148,163,184,0.14)] cursor-pointer"
    >
      <div>
        {/* Cover Thumbnail if attached */}
        {resource.thumbnail && (
          <div className="mb-3.5 h-36 w-full overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
            <img src={resource.thumbnail} alt={resource.title} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
          </div>
        )}

        {/* Header Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 border border-slate-100 shadow-sm">
              <PlatformIcon category={displayCategory} className="h-5 w-5" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                  CATEGORY_COLORS[displayCategory] || 'bg-slate-100 text-slate-600'
                }`}
              >
                {displayCategory}
              </span>

              {/* Status Badge */}
              {resource.status && resource.status !== 'Saved' && (
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold border ${getStatusBadgeStyles(resource.status)}`}>
                  {resource.status}
                </span>
              )}

              {/* Reading time badge */}
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                <Clock className="h-2.5 w-2.5" />
                {calculateReadingTime()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={toggleFavorite}
              className={`p-1.5 rounded-full transition-colors ${isFavorite ? 'text-rose-500 bg-rose-50' : 'text-slate-300 hover:text-slate-500'}`}
              title="Favorite"
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-rose-500' : ''}`} />
            </button>
            <span className="text-[10px] font-medium text-slate-400">
              {new Date(resource.createdAt || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </span>
          </div>
        </div>

        {/* Title */}
        <h3 className="mt-3 text-base font-bold leading-tight tracking-tight text-slate-900 line-clamp-2">
          {resource.title}
        </h3>

        {/* Description */}
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 line-clamp-2 min-h-[36px]">
          {resource.description || 'Saved resource item'}
        </p>

        {/* Progress bar for "In Progress" resource */}
        {resource.status === 'In Progress' && typeof resource.progressPercentage === 'number' && (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between items-center text-[10px] font-bold text-slate-450">
              <span>Study Progress</span>
              <span>{resource.progressPercentage}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-650 rounded-full transition-all duration-300"
                style={{ width: `${resource.progressPercentage}%` }}
              />
            </div>
          </div>
        )}

        {/* Tags */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(resource.tags || []).length > 0 ? (
            resource.tags.map((tag) => (
              <span
                key={`${resource.id}-${tag}`}
                className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-100"
              >
                <Tag className="h-2.5 w-2.5 text-slate-400" />
                {tag}
              </span>
            ))
          ) : null}
        </div>
      </div>

      {/* Footer / Actions Area */}
      <div className="mt-4 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleBookmark}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${
                isBookmarked ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-blue-600' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleShare}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${
                copied ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
            </button>
          </div>

          {/* Action Open Button */}
          <div className="flex gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewDoc && onViewDoc(resource);
              }}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-indigo-50 hover:bg-indigo-100 px-3 text-xs font-bold text-indigo-650"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Study Workspace</span>
            </button>
            {resource.link && !resource.link.startsWith('data:') && !resource.link.startsWith('file:') && (
              <a
                href={resource.link}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
              >
                <span>Open Link</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Management Controls */}
        <div className="mt-2.5 flex items-center justify-end gap-1 border-t border-dashed border-slate-100 pt-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(resource);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600 border border-slate-100 hover:bg-slate-100"
          >
            <PencilLine className="h-3 w-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(resource.id);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-600 border border-rose-100 hover:bg-rose-100"
          >
            <Trash2 className="h-3 w-3" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </article>
  );
}
