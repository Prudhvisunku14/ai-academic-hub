import React from 'react';

export default function LoadingState() {
  return (
    <div className="space-y-4 px-4">
      {[...Array(3)].map((_, index) => (
        <div
          key={index}
          className="rounded-[20px] border border-slate-100 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)] space-y-4"
        >
          {/* Header Row Skeleton */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="h-3.5 w-12 animate-pulse rounded bg-slate-100" />
          </div>

          {/* Title Skeleton */}
          <div className="space-y-1.5 pt-1">
            <div className="h-4.5 w-3/4 animate-pulse rounded bg-slate-100" />
            <div className="h-4.5 w-1/2 animate-pulse rounded bg-slate-100" />
          </div>

          {/* Description Skeleton */}
          <div className="space-y-1.5">
            <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-5/6 animate-pulse rounded bg-slate-100" />
          </div>

          {/* Badges Skeleton */}
          <div className="flex gap-2">
            <div className="h-5 w-12 animate-pulse rounded-full bg-slate-100" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-slate-100" />
          </div>

          {/* Actions Skeleton */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="flex gap-2">
              <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
              <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
            </div>
            <div className="h-10 w-28 animate-pulse rounded-full bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
