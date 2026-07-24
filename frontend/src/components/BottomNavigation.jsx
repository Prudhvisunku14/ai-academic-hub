import React from 'react';
import { Library, Layers, Sparkles, BarChart3, User } from 'lucide-react';

export default function BottomNavigation({ activeTab, setActiveTab }) {
  const navItems = [
    { id: 'library', label: 'Library', icon: Library },
    { id: 'collections', label: 'Collections', icon: Layers },
    { id: 'ai', label: 'Ask AI', icon: Sparkles },
    { id: 'stats', label: 'Dashboard', icon: BarChart3 },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-100 bg-white/95 px-3 py-1.5 pb-safe shadow-[0_-4px_24px_-4px_rgba(148,163,184,0.12)] backdrop-blur-md">
      <div className="mx-auto flex max-w-md md:max-w-lg lg:max-w-xl justify-around">
        {navItems.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className="group flex flex-col items-center justify-center outline-none min-h-[48px] w-16 transition-all duration-200"
              aria-label={label}
            >
              {/* Active Pill Background */}
              <div
                className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-all duration-300 ${
                  isActive
                    ? 'bg-blue-600/10 text-blue-600'
                    : 'text-slate-500 hover:bg-slate-100/80 hover:text-slate-700'
                }`}
              >
                <Icon
                  className={`h-4.5 w-4.5 transition-transform duration-300 ${
                    isActive ? 'scale-110 stroke-[2.5px]' : 'scale-100'
                  }`}
                />
              </div>

              {/* Label */}
              <span
                className={`mt-0.5 text-[9px] font-medium tracking-wide transition-colors duration-200 ${
                  isActive ? 'font-bold text-blue-600' : 'text-slate-400'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
