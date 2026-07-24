import React, { useState } from 'react';
import { Sparkles, Check, BookOpen, GraduationCap, ArrowRight } from 'lucide-react';
import { FIELDS_OF_STUDY, ACADEMIC_YEARS, INTEREST_TOPICS } from '../lib/constants';

export default function OnboardingModal({ isOpen, onComplete }) {
  const [formData, setFormData] = useState({
    name: '',
    fieldOfStudy: 'Computer Science',
    college: '',
    year: '3rd Year',
    interests: ['DSA', 'Web Development'],
  });

  if (!isOpen) return null;

  const toggleInterest = (topic) => {
    setFormData((prev) => {
      const exists = prev.interests.includes(topic);
      if (exists) {
        return { ...prev, interests: prev.interests.filter((t) => t !== topic) };
      }
      return { ...prev, interests: [...prev.interests, topic] };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    const profileData = {
      ...formData,
      name: formData.name.trim(),
      college: formData.college.trim(),
      completedAt: new Date().toISOString(),
    };

    localStorage.setItem('academic_hub_profile', JSON.stringify(profileData));
    onComplete(profileData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-md sm:items-center sm:p-4 animate-fadeIn">
      <div
        className="w-full max-h-[92vh] overflow-y-auto rounded-t-[28px] border border-slate-100 bg-white shadow-2xl transition-all duration-300 sm:max-w-lg sm:rounded-[28px] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-slate-200 sm:hidden" />

        {/* Modal Header */}
        <div className="px-6 pt-6 text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 border border-blue-100 shadow-sm text-blue-600">
            <GraduationCap className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Welcome to Academic Hub</h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Personalize your study hub to get tailored recommendations and smart AI learning tools.
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Full Name */}
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">Full Name *</span>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Alex Johnson"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10"
            />
          </label>

          {/* Field of Study & Year */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">Field of Study</span>
              <select
                value={formData.fieldOfStudy}
                onChange={(e) => setFormData({ ...formData, fieldOfStudy: e.target.value })}
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              >
                {FIELDS_OF_STUDY.map((field) => (
                  <option key={field} value={field}>
                    {field}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">Academic Year</span>
              <select
                value={formData.year}
                onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              >
                {ACADEMIC_YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* College / University (Optional) */}
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">College / University <span className="text-slate-400 font-normal">(optional)</span></span>
            <input
              type="text"
              value={formData.college}
              onChange={(e) => setFormData({ ...formData, college: e.target.value })}
              placeholder="e.g. Stanford University / Tech Campus"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white"
            />
          </label>

          {/* Interests Chips */}
          <div className="space-y-2 pt-1">
            <span className="text-xs font-bold text-slate-700 block">Areas of Interest & Study Goals</span>
            <div className="flex flex-wrap gap-2">
              {INTEREST_TOPICS.map((topic) => {
                const isSelected = formData.interests.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleInterest(topic)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                    <span>{topic}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Submit Action */}
          <button
            type="submit"
            className="mt-6 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 transition-all active:scale-95"
          >
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
