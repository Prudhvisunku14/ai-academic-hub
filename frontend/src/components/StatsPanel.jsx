import React from 'react';
import { FolderOpenDot, Layers3, Tags } from 'lucide-react';

export default function StatsPanel({ resources }) {
  const total = resources.length;
  const categories = new Set(resources.map((resource) => resource.category)).size;
  const tags = new Set(resources.flatMap((resource) => resource.tags || [])).size;

  const stats = [
    {
      label: `${total} Resource${total === 1 ? '' : 's'}`,
      icon: FolderOpenDot,
      className: 'bg-blue-50 text-blue-700 border-blue-100/60',
    },
    {
      label: `${categories} Platform${categories === 1 ? '' : 's'}`,
      icon: Layers3,
      className: 'bg-indigo-50 text-indigo-700 border-indigo-100/60',
    },
    {
      label: `${tags} Topic${tags === 1 ? '' : 's'}`,
      icon: Tags,
      className: 'bg-amber-50 text-amber-700 border-amber-100/60',
    },
  ];

  return (
    <section className="px-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[20px] bg-white border border-slate-100 p-3.5 shadow-[0_4px_20px_-4px_rgba(148,163,184,0.06)]">
        {stats.map(({ label, icon: Icon, className }) => (
          <div
            key={label}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold tracking-wide transition-all ${className}`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="truncate">{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
