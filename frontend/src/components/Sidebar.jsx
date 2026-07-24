import { BookMarked, FolderKanban, LayoutGrid, Sparkles } from 'lucide-react';

const navItems = [
  { label: 'Dashboard', icon: LayoutGrid },
  { label: 'Collections', icon: FolderKanban },
  { label: 'Study Stack', icon: BookMarked },
];

export default function Sidebar({ onCreate }) {
  return (
    <aside className="hidden w-72 shrink-0 border-r border-black/10 bg-[#f6f5f4] px-5 py-6 lg:flex lg:flex-col">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#615d59] shadow-sm">
          <Sparkles className="h-3.5 w-3.5 text-[#0075de]" />
          Academic Resource Hub
        </div>
        <div className="mt-6 space-y-1">
          {navItems.map(({ label, icon: Icon }, index) => (
            <button
              key={label}
              type="button"
              className={`flex w-full items-center gap-3 rounded-[6px] px-3 py-2 text-left text-sm font-medium transition-colors duration-200 ${
                index === 0 ? 'bg-white text-[#31302e] shadow-sm' : 'text-[#615d59] hover:bg-[#efeeec]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 rounded-[8px] border border-black/[0.06] bg-white p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#615d59]">Quick capture</p>
        <p className="mt-2 text-sm leading-6 text-[#31302e]">
          Save coding problems, docs, tutorials, and notes in one calm workspace.
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="mt-4 w-full rounded-[6px] bg-[#0075de] px-3 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-[#005fb8]"
        >
          Add resource
        </button>
      </div>

      <div className="mt-auto rounded-[8px] bg-[#d3e5ef]/45 p-4 text-sm text-[#31302e]">
        <p className="font-semibold">Built for daily use</p>
        <p className="mt-1 leading-6 text-[#615d59]">
          The layout stays focused, searchable, and fast even as your learning library grows.
        </p>
      </div>
    </aside>
  );
}
