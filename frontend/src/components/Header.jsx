import React from 'react';
import { Sparkles, Library, User } from 'lucide-react';

export default function Header({ totalResources, profile }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 px-4 py-3 backdrop-blur-md">
      <div className="mx-auto flex max-w-md items-center justify-between">
        {/* App Branding */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600 font-bold">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-slate-900 leading-tight">
              {profile?.name ? `Hello, ${profile.name.split(' ')[0]} 👋` : 'Academic Hub'}
            </h1>
            <p className="text-[10px] font-medium text-slate-400">
              {profile?.fieldOfStudy ? profile.fieldOfStudy : 'Revisit knowledge instantly'}
            </p>
          </div>
        </div>

        {/* Compact Resource Badge */}
        <div className="flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-600 border border-slate-100 shadow-2xs">
          <Library className="h-3 w-3 text-blue-500" />
          <span>{totalResources} saved</span>
        </div>
      </div>
    </header>
  );
}
