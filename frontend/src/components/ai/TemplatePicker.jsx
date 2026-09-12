import React from 'react';
import { ChevronDown, ChevronUp, Check } from 'lucide-react';
import { TEMPLATES } from './templates';

export default function TemplatePicker({ selectedId, onSelect }) {
  const [open, setOpen] = React.useState(false);
  const selected = TEMPLATES.find((t) => t.id === selectedId) || TEMPLATES[0];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all"
      >
        <div className="flex items-center gap-2">
          <span>{selected.emoji}</span>
          <span>{selected.label}</span>
          <span className="hidden sm:inline text-slate-400 dark:text-slate-500 font-normal">— {selected.description}</span>
        </div>
        {open ? <ChevronUp className="h-3.5 w-3.5 text-slate-400" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
      </button>

      {open && (
        <div className="absolute z-50 mt-1.5 w-full rounded-2xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-xl overflow-hidden">
          <div className="max-h-72 overflow-y-auto py-1.5">
            {TEMPLATES.map((tpl) => {
              const isActive = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => { onSelect(tpl.id); setOpen(false); }}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors ${isActive ? 'bg-blue-50 dark:bg-blue-900/30' : ''}`}
                >
                  <span className="text-base">{tpl.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold truncate ${isActive ? 'text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-200'}`}>
                      {tpl.label}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{tpl.description}</p>
                  </div>
                  {isActive && <Check className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
