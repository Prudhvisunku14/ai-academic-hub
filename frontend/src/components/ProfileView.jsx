import React, { useState } from 'react';
import {
  User,
  GraduationCap,
  BookOpen,
  FileText,
  Sparkles,
  Flame,
  Moon,
  Sun,
  Edit3,
  Award,
  BarChart2,
  CheckCircle2
} from 'lucide-react';

export default function ProfileView({ resources, profile, onEditProfile }) {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('academic_hub_dark') === 'true');

  const toggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    localStorage.setItem('academic_hub_dark', String(next));
  };

  const pdfCount = resources.filter((r) => r.category?.includes('PDF') || r.link?.endsWith('.pdf') || r.fileData).length;
  const notesCount = resources.filter((r) => r.category?.includes('Notes') || r.category?.includes('DOCX') || r.category?.includes('Markdown')).length;

  return (
    <div className="space-y-4 px-4 pb-6">
      {/* Profile Card Header */}
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-blue-600 to-indigo-700 p-6 text-white shadow-xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 text-white font-bold text-xl shadow-inner">
              {profile?.name ? profile.name.charAt(0).toUpperCase() : 'S'}
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">{profile?.name || 'Student Explorer'}</h2>
              <p className="text-xs font-medium text-blue-100">{profile?.fieldOfStudy || 'Computer Science'}</p>
              <p className="text-[10px] text-blue-200 mt-0.5">{profile?.college || 'University Campus'} • {profile?.year || '3rd Year'}</p>
            </div>
          </div>

          <button
            onClick={onEditProfile}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Edit Profile"
          >
            <Edit3 className="h-4 w-4" />
          </button>
        </div>

        {/* Study Streak Banner */}
        <div className="mt-5 flex items-center justify-between rounded-xl bg-white/10 px-4 py-2.5 backdrop-blur-sm border border-white/15">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-amber-300 animate-pulse" />
            <span className="text-xs font-bold">Study Streak</span>
          </div>
          <span className="text-xs font-extrabold bg-amber-400/20 text-amber-200 px-3 py-1 rounded-full border border-amber-300/30">
            🔥 5 Days Active
          </span>
        </div>
      </div>

      {/* Grid Quick Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-black text-slate-900 leading-none">{resources.length}</span>
            <span className="block text-[10px] font-bold text-slate-400 mt-0.5">Saved Resources</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-black text-slate-900 leading-none">{pdfCount}</span>
            <span className="block text-[10px] font-bold text-slate-400 mt-0.5">PDFs & Documents</span>
          </div>
        </div>
      </div>

      {/* Interests & Topics Chips */}
      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Award className="h-4 w-4 text-blue-600" />
          My Study Interests
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {(profile?.interests || ['DSA', 'AI/ML', 'Web Development']).map((topic) => (
            <span
              key={topic}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 border border-blue-100"
            >
              <CheckCircle2 className="h-3 w-3 text-blue-500" />
              {topic}
            </span>
          ))}
        </div>
      </div>

      {/* Preferences / Toggles */}
      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Settings & Preferences</h3>
        
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2.5">
            {darkMode ? <Moon className="h-4 w-4 text-indigo-500" /> : <Sun className="h-4 w-4 text-amber-500" />}
            <span className="text-xs font-semibold text-slate-700">Dark Theme Preference</span>
          </div>
          <button
            onClick={toggleDarkMode}
            className={`relative h-6 w-11 rounded-full transition-colors ${darkMode ? 'bg-blue-600' : 'bg-slate-200'}`}
          >
            <div
              className={`h-5 w-5 rounded-full bg-white transition-transform ${darkMode ? 'translate-x-5' : 'translate-x-0.5'}`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
