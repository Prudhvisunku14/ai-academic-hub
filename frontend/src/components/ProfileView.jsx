import React, { useState } from 'react';
import {
  BookOpen,
  FileText,
  Sparkles,
  Flame,
  Moon,
  Sun,
  Edit3,
  Award,
  CheckCircle2,
  Target,
  Laptop,
  LogOut,
} from 'lucide-react';

export default function ProfileView({ resources, profile, onEditProfile, onLogout }) {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('academic_hub_dark') === 'true');

  const toggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    localStorage.setItem('academic_hub_dark', String(next));
  };

  const displayName = profile?.name || profile?.fullName || 'Student Explorer';
  const displayYear = profile?.year || profile?.academicYear || '3rd Year';
  const pdfCount = resources.filter((r) => r.category?.includes('PDF') || r.link?.endsWith('.pdf') || r.fileData).length;

  return (
    <div className="space-y-4 px-4 pb-6">
      {/* Profile Card Header */}
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-blue-600 to-indigo-700 p-6 text-white shadow-xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 text-white font-bold text-xl shadow-inner">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">{displayName}</h2>
              {profile?.username && (
                <p className="text-[10px] font-bold text-blue-200">@{profile.username}</p>
              )}
              <p className="text-xs font-medium text-blue-100">{profile?.fieldOfStudy || 'Computer Science'}</p>
              <p className="text-[10px] text-blue-200 mt-0.5">{profile?.college || 'University Campus'} • {displayYear}</p>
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
            🔥 Active Today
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

      {/* Interests */}
      {(profile?.interests || []).length > 0 && (
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Award className="h-4 w-4 text-blue-600" />
            My Study Interests
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {profile.interests.map((topic) => (
              <span key={topic} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 border border-blue-100">
                <CheckCircle2 className="h-3 w-3 text-blue-500" />
                {topic}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Learning Goals */}
      {(profile?.learningGoals || []).length > 0 && (
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Target className="h-4 w-4 text-rose-500" />
            Learning Goals
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {profile.learningGoals.map((goal) => (
              <span key={goal} className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 border border-rose-100">
                {goal}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Favorite Platforms */}
      {(profile?.favoritePlatforms || []).length > 0 && (
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Laptop className="h-4 w-4 text-emerald-600" />
            Favorite Platforms
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {profile.favoritePlatforms.map((p) => (
              <span key={p} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-100">
                {p}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* AI Preferences */}
      {(profile?.aiPreferences || []).length > 0 && (
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-violet-500" />
            AI Preferences
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {profile.aiPreferences.map((pref) => (
              <span key={pref} className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700 border border-violet-100">
                {pref}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Settings */}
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
            <div className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${darkMode ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
      </div>

      {/* Logout / Reset */}
      <button
        onClick={onLogout}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3.5 text-xs font-bold text-rose-600 hover:bg-rose-100 active:scale-[0.98] transition-all"
      >
        <LogOut className="h-4 w-4" />
        Reset Onboarding / Logout
      </button>
    </div>
  );
}
