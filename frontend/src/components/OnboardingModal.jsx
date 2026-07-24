import React, { useState, useEffect } from 'react';
import {
  Sparkles, Check, GraduationCap, ArrowRight, ArrowLeft,
  User, School, Target, Compass, Smile, Laptop
} from 'lucide-react';
import { FIELDS_OF_STUDY, ACADEMIC_YEARS } from '../lib/constants';

const INTEREST_TOPICS = [
  'DSA',
  'Web Development',
  'AI/ML',
  'Competitive Programming',
  'DevOps',
  'System Design',
  'Cyber Security',
  'Data Science',
  'App Development',
  'Blockchain',
  'Research',
  'Placements',
  'Interview Preparation',
];

// Step categories/types for Step 5, 6, 7
const LEARNING_GOAL_OPTIONS = [
  'Save learning resources',
  'Organize notes',
  'Prepare for placements',
  'Learn new technologies',
  'Research',
  'Exam preparation',
  'AI-powered study assistant'
];

const FAVORITE_PLATFORM_OPTIONS = [
  'GitHub',
  'LinkedIn',
  'GeeksforGeeks',
  'LeetCode',
  'Codeforces',
  'YouTube',
  'Medium',
  'Dev.to',
  'Research Papers',
  'Instagram',
  'Others'
];

const AI_PREFERENCE_OPTIONS = [
  'Summarize resources',
  'Explain difficult topics',
  'Generate flashcards',
  'Generate quizzes',
  'Create revision notes',
  'Recommend resources',
  'Chat with my notes'
];

export default function OnboardingModal({ isOpen, profile, onComplete }) {
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    email: '',
    college: '',
    fieldOfStudy: 'Computer Science',
    year: '3rd Year',
    interests: [],
    learningGoals: [],
    favoritePlatforms: [],
    aiPreferences: []
  });

  // Pre-populate if editing/profile exists
  useEffect(() => {
    if (profile) {
      setFormData({
        name: profile.name || profile.fullName || '',
        username: profile.username || '',
        email: profile.email || '',
        college: profile.college || '',
        fieldOfStudy: profile.fieldOfStudy || 'Computer Science',
        year: profile.year || profile.academicYear || '3rd Year',
        interests: profile.interests || [],
        learningGoals: profile.learningGoals || [],
        favoritePlatforms: profile.favoritePlatforms || [],
        aiPreferences: profile.aiPreferences || []
      });
      // Start at Step 2 (skip Welcome page when editing)
      setStep(2);
    } else {
      // Check if temporary draft exists in localStorage for auto-saving progress
      const draft = localStorage.getItem('academic_hub_onboarding_draft');
      if (draft) {
        try {
          const parsed = JSON.parse(draft);
          setFormData((prev) => ({ ...prev, ...parsed }));
        } catch (e) {
          console.warn('Error reading onboarding draft:', e);
        }
      }
    }
  }, [profile, isOpen]);

  // Auto-save progress to localStorage on form changes (only when not completed)
  useEffect(() => {
    if (!profile && isOpen) {
      localStorage.setItem('academic_hub_onboarding_draft', JSON.stringify(formData));
    }
  }, [formData, profile, isOpen]);

  if (!isOpen) return null;

  // Toggle selection arrays
  const handleToggleItem = (field, item) => {
    setFormData((prev) => {
      const currentList = prev[field] || [];
      const exists = currentList.includes(item);
      const updatedList = exists 
        ? currentList.filter((val) => val !== item)
        : [...currentList, item];
      return { ...prev, [field]: updatedList };
    });
  };

  // Validation function for current step
  const validateStep = () => {
    const newErrors = {};
    if (step === 2) {
      if (!formData.name.trim()) {
        newErrors.name = 'Full Name is required';
      } else if (formData.name.trim().length < 2) {
        newErrors.name = 'Full Name must be at least 2 characters';
      }

      const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
      if (!formData.username.trim()) {
        newErrors.username = 'Username is required';
      } else if (!usernameRegex.test(formData.username.trim())) {
        newErrors.username = 'Username must be 3-20 characters (letters, numbers, and underscores only)';
      }

      if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        newErrors.email = 'Please enter a valid email address';
      }
    } else if (step === 3) {
      if (!formData.college.trim()) {
        newErrors.college = 'College/University name is required';
      } else if (formData.college.trim().length < 2) {
        newErrors.college = 'College name must be at least 2 characters';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Move next/back
  const handleNext = () => {
    if (validateStep()) {
      setStep((s) => s + 1);
    }
  };

  const handleBack = () => {
    setStep((s) => Math.max(1, s - 1));
  };

  // Submit complete data
  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    const profileData = {
      ...formData,
      name: formData.name.trim(),
      username: formData.username.trim().toLowerCase(),
      college: formData.college.trim(),
      email: formData.email.trim() || null,
      completedAt: new Date().toISOString(),
    };
    await onComplete(profileData);
    localStorage.removeItem('academic_hub_onboarding_draft');
    setIsSubmitting(false);
  };

  // Step Progress percentage
  const progressPercent = (step / 8) * 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-md animate-fade-in">
      <div
        className="relative flex flex-col w-full max-h-[85vh] max-w-lg rounded-3xl border border-slate-100 bg-white shadow-2xl overflow-hidden transition-all duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Step Progress Bar Indicator */}
        <div className="w-full h-1.5 bg-slate-100">
          <div 
            className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-300" 
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Top Header Card Info */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-slate-50">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 font-bold text-xs">
              {step}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Step {step} of 8
            </span>
          </div>
          {profile && (
            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-full px-2 py-0.5">
              Editing Profile
            </span>
          )}
        </div>

        {/* Content Wizard Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* STEP 1: WELCOME SCREEN */}
          {step === 1 && (
            <div className="text-center py-6 space-y-6 animate-slide-in">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 border border-blue-100 shadow-sm text-blue-600">
                <GraduationCap className="h-9 w-9" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black tracking-tight text-slate-900">
                  Welcome to Academic Hub
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Your unified personal library to save notes, code, research articles, and learn seamlessly with offline-capable search. Let's personalize your setup!
                </p>
              </div>
              <div className="pt-4 max-w-sm mx-auto space-y-3 text-left">
                <div className="flex items-center gap-3 text-xs text-slate-600 font-semibold">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold">✓</span>
                  <span>Organize LeetCode, GitHub & YouTube links</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 font-semibold">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold">✓</span>
                  <span>Extract PDF Text & notes directly</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 font-semibold">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold">✓</span>
                  <span>Perform offline semantic resource retrieval</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: BASIC INFORMATION */}
          {step === 2 && (
            <div className="space-y-4 animate-slide-in">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <User className="h-5 w-5 text-blue-500" />
                  Basic Information
                </h3>
                <p className="text-[11px] text-slate-400">Let's start with your profile identities.</p>
              </div>

              <div className="space-y-3.5 pt-2">
                {/* Full Name */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">Full Name *</span>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Alex Johnson"
                    className={`h-11 w-full rounded-xl border bg-slate-50 px-4 text-xs font-medium text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10 ${
                      errors.name ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-200'
                    }`}
                  />
                  {errors.name && <span className="text-[10px] text-rose-500 font-semibold block">{errors.name}</span>}
                </label>

                {/* Username */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">Username (unique) *</span>
                  <input
                    type="text"
                    required
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    placeholder="e.g. alex_j"
                    className={`h-11 w-full rounded-xl border bg-slate-50 px-4 text-xs font-medium text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10 ${
                      errors.username ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-200'
                    }`}
                  />
                  {errors.username && <span className="text-[10px] text-rose-500 font-semibold block">{errors.username}</span>}
                </label>

                {/* Email Address */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">Email Address <span className="text-slate-400 font-normal">(optional)</span></span>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="e.g. alex@example.com"
                    className={`h-11 w-full rounded-xl border bg-slate-50 px-4 text-xs font-medium text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10 ${
                      errors.email ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-200'
                    }`}
                  />
                  {errors.email && <span className="text-[10px] text-rose-500 font-semibold block">{errors.email}</span>}
                </label>
              </div>
            </div>
          )}

          {/* STEP 3: ACADEMIC PROFILE */}
          {step === 3 && (
            <div className="space-y-4 animate-slide-in">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <School className="h-5 w-5 text-indigo-500" />
                  Academic Profile
                </h3>
                <p className="text-[11px] text-slate-400">Tell us about your college studies.</p>
              </div>

              <div className="space-y-3.5 pt-2">
                {/* College */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">College / University *</span>
                  <input
                    type="text"
                    required
                    value={formData.college}
                    onChange={(e) => setFormData({ ...formData, college: e.target.value })}
                    placeholder="e.g. Indian Institute of Technology Mandi"
                    className={`h-11 w-full rounded-xl border bg-slate-50 px-4 text-xs font-medium text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10 ${
                      errors.college ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-200'
                    }`}
                  />
                  {errors.college && <span className="text-[10px] text-rose-500 font-semibold block">{errors.college}</span>}
                </label>

                {/* Field of Study */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">Field of Study</span>
                  <select
                    value={formData.fieldOfStudy}
                    onChange={(e) => setFormData({ ...formData, fieldOfStudy: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  >
                    {FIELDS_OF_STUDY.map((field) => (
                      <option key={field} value={field}>
                        {field}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Academic Year */}
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">Current Year</span>
                  <select
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  >
                    {ACADEMIC_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr === 'Graduate / Alum' ? 'Graduate' : yr}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* STEP 4: AREAS OF INTEREST */}
          {step === 4 && (
            <div className="space-y-4 animate-slide-in">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Compass className="h-5 w-5 text-amber-500" />
                  Areas of Interest
                </h3>
                <p className="text-[11px] text-slate-400">Select topics you are interested in exploring.</p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {INTEREST_TOPICS.map((topic) => {
                  const isSelected = formData.interests.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => handleToggleItem('interests', topic)}
                      className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition-all duration-200 active:scale-95 ${
                        isSelected
                          ? 'bg-blue-600 border-blue-600 text-white shadow-sm shadow-blue-500/20'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {isSelected ? <Check className="h-3 w-3" /> : <PlusIcon />}
                      <span>{topic}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: LEARNING GOALS */}
          {step === 5 && (
            <div className="space-y-4 animate-slide-in">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Target className="h-5 w-5 text-rose-500" />
                  Learning Goals
                </h3>
                <p className="text-[11px] text-slate-400">What do you primarily want to use Academic Hub for?</p>
              </div>

              <div className="space-y-2 pt-2">
                {LEARNING_GOAL_OPTIONS.map((goal) => {
                  const isSelected = formData.learningGoals.includes(goal);
                  return (
                    <button
                      key={goal}
                      type="button"
                      onClick={() => handleToggleItem('learningGoals', goal)}
                      className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left text-xs font-bold transition-all duration-200 active:scale-[0.98] ${
                        isSelected
                          ? 'bg-blue-50/50 border-blue-500 text-blue-700 shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{goal}</span>
                      <div className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                        isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'
                      }`}>
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 6: FAVORITE PLATFORMS */}
          {step === 6 && (
            <div className="space-y-4 animate-slide-in">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Laptop className="h-5 w-5 text-emerald-500" />
                  Favorite Platforms
                </h3>
                <p className="text-[11px] text-slate-400">Select platforms you frequently save learning material from.</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                {FAVORITE_PLATFORM_OPTIONS.map((platform) => {
                  const isSelected = formData.favoritePlatforms.includes(platform);
                  return (
                    <button
                      key={platform}
                      type="button"
                      onClick={() => handleToggleItem('favoritePlatforms', platform)}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-bold transition-all duration-200 active:scale-95 ${
                        isSelected
                          ? 'bg-blue-50/50 border-blue-500 text-blue-700 shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${
                        isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'
                      }`}>
                        {isSelected && <Check className="h-3 w-3" />}
                      </div>
                      <span className="truncate">{platform}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 7: AI PREFERENCES */}
          {step === 7 && (
            <div className="space-y-4 animate-slide-in">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-violet-500 animate-pulse" />
                  AI Preferences
                </h3>
                <p className="text-[11px] text-slate-400">How would you like AI to help you?</p>
              </div>

              <div className="space-y-2 pt-2">
                {AI_PREFERENCE_OPTIONS.map((pref) => {
                  const isSelected = formData.aiPreferences.includes(pref);
                  return (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => handleToggleItem('aiPreferences', pref)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left text-xs font-bold transition-all duration-200 active:scale-[0.98] ${
                        isSelected
                          ? 'bg-blue-50/50 border-blue-500 text-blue-700'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{pref}</span>
                      <div className={`flex h-4.5 w-4.5 items-center justify-center rounded-full border transition-all ${
                        isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'
                      }`}>
                        {isSelected && <Check className="h-3 w-3" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 8: FINISH */}
          {step === 8 && (
            <div className="text-center py-8 space-y-6 animate-slide-in">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 border border-emerald-100 shadow-sm text-emerald-600 animate-bounce">
                <Smile className="h-9 w-9" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black tracking-tight text-slate-900">
                  Your Academic Hub is ready!
                </h2>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Welcome, <span className="font-bold text-slate-800">{formData.name}</span>! Your profile is set up. Start saving resources, notes, and PDFs — all fully searchable offline.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-left max-w-sm mx-auto space-y-2.5">
                <h4 className="text-[11px] font-black uppercase text-slate-400 tracking-wider">Profile Summary</h4>
                <div className="text-xs text-slate-600 grid grid-cols-3 gap-y-1.5 gap-x-2">
                  <span className="font-bold">Username:</span>
                  <span className="col-span-2 text-slate-800 truncate">@{formData.username}</span>
                  
                  <span className="font-bold">University:</span>
                  <span className="col-span-2 text-slate-800 truncate">{formData.college}</span>
                  
                  <span className="font-bold">Degree:</span>
                  <span className="col-span-2 text-slate-800 truncate">{formData.fieldOfStudy}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 p-5">
          {/* Back button (only if step > 1) */}
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 hover:bg-slate-100 active:scale-95 transition-all"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          ) : (
            <div /> // empty spacer to push next button right
          )}

          {/* Next / Finish Action button */}
          {step < 8 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-5 text-xs font-bold text-white shadow-md shadow-blue-600/10 hover:bg-blue-700 active:scale-95 transition-all"
            >
              <span>Next</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-6 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:bg-blue-700 active:scale-95 transition-all disabled:opacity-50"
            >
              <span>{isSubmitting ? 'Saving...' : 'Enter Dashboard'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Simple helper icon components
function PlusIcon() {
  return (
    <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}
