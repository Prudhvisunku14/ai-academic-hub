import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Bookmark,
  Highlighter,
  Download,
  FileText,
  Edit3,
  Loader2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Award,
  Layers,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  CheckCircle,
  BookOpen,
  Trash2,
  BrainCircuit,
  CornerDownRight,
  Activity,
  Plus
} from 'lucide-react';
import { flashcardApi, quizApi, resourceApi, fileApi } from '../lib/api';

export default function PDFNotesViewerModal({
  resource: initialResource,
  isOpen,
  onClose,
  updateStatus,
  analyzeResource,
}) {
  const [resource, setResource] = useState(initialResource);
  const [highlights, setHighlights] = useState([]);
  const [newNoteText, setNewNoteText] = useState('');
  const [savedNotes, setSavedNotes] = useState([]);
  const [bookmarkedPages, setBookmarkedPages] = useState([1]);

  // Main Tabs: 'reader', 'insights', 'learning', 'similar', 'notes'
  const [activeTab, setActiveTab] = useState('reader');
  
  // Sub-tabs inside Learning: 'status', 'flashcards', 'quiz'
  const [learningSubTab, setLearningSubTab] = useState('status');

  const [isLoadingPdf, setIsLoadingPdf] = useState(true);
  const [hasPdfError, setHasPdfError] = useState(false);

  // Status State
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusVal, setStatusVal] = useState('Saved');
  const [progressVal, setProgressVal] = useState(0);

  // AI Tagging/Insights state
  const [analyzing, setAnalyzing] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [updatingTags, setUpdatingTags] = useState(false);

  // Flashcards state
  const [flashcards, setFlashcards] = useState([]);
  const [loadingFlashcards, setLoadingFlashcards] = useState(false);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [flashcardCount, setFlashcardCount] = useState(10);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Quiz state
  const [quiz, setQuiz] = useState(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizQuestionCount, setQuizQuestionCount] = useState(10);
  const [currentQuizQIndex, setCurrentQuizQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState([]);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [attemptResult, setAttemptResult] = useState(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Similar resources state
  const [similarResources, setSimilarResources] = useState([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);

  useEffect(() => {
    if (isOpen && initialResource) {
      setResource(initialResource);
      setStatusVal(initialResource.status || 'Saved');
      setProgressVal(initialResource.progressPercentage || 0);
      setIsLoadingPdf(true);
      setHasPdfError(false);
      
      // Reset active tabs
      setActiveTab('reader');
      setLearningSubTab('status');
      
      // Load flashcards, quiz and similar in background
      loadFlashcards(initialResource.id);
      loadQuiz(initialResource.id);
      loadSimilar(initialResource.id);
    }
  }, [isOpen, initialResource]);

  // Uploaded files are private: fetch with the auth header and preview through a blob URL.
  const [blobUrl, setBlobUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    let created = '';
    setBlobUrl('');
    if (isOpen && resource?.fileId) {
      fileApi.blobUrl(resource.fileId)
        .then((u) => { if (cancelled) URL.revokeObjectURL(u); else { created = u; setBlobUrl(u); } })
        .catch(() => { if (!cancelled) setHasPdfError(true); });
    }
    return () => { cancelled = true; if (created) URL.revokeObjectURL(created); };
  }, [isOpen, resource?.fileId]);

  if (!isOpen || !resource) return null;

  // Resolve valid public HTTP URL
  const rawUrl = resource.fileUrl || resource.link || '';
  const resolvedPdfUrl = resource.fileId ? blobUrl : rawUrl;

  const isPdf =
    resource.category?.includes('PDF') ||
    resource.uiCategory?.includes('PDF') ||
    resolvedPdfUrl.toLowerCase().includes('.pdf') ||
    Boolean(resource.fileId && /\.pdf$/i.test(resource.fileName || ''));

  const isDocx = resource.category?.includes('DOCX') || resource.uiCategory?.includes('DOCX');

  // --- Flashcard & Quiz APIs ---
  async function loadFlashcards(id) {
    try {
      setLoadingFlashcards(true);
      const res = await flashcardApi.getByResource(id);
      setFlashcards(res.data || []);
      setCurrentCardIndex(0);
      setIsFlipped(false);
    } catch (err) {
      console.error('Failed to load flashcards:', err);
    } finally {
      setLoadingFlashcards(false);
    }
  };

  const handleGenerateFlashcards = async (regenerate = false) => {
    try {
      setGeneratingFlashcards(true);
      const res = await flashcardApi.generate(resource.id, flashcardCount, regenerate);
      setFlashcards(res.data || []);
      setCurrentCardIndex(0);
      setIsFlipped(false);
    } catch (err) {
      alert(err.message || 'Failed to generate flashcards');
    } finally {
      setGeneratingFlashcards(false);
    }
  };

  const handleDeleteFlashcard = async (cardId) => {
    if (!window.confirm('Delete this flashcard?')) return;
    try {
      await flashcardApi.delete(cardId);
      setFlashcards((prev) => prev.filter((c) => c._id !== cardId));
      if (currentCardIndex >= flashcards.length - 1 && currentCardIndex > 0) {
        setCurrentCardIndex((i) => i - 1);
      }
      setIsFlipped(false);
    } catch (err) {
      alert('Failed to delete flashcard');
    }
  };

  async function loadQuiz(id) {
    try {
      setLoadingQuiz(true);
      const res = await quizApi.getByResource(id);
      setQuiz(res.data || null);
      setCurrentQuizQIndex(0);
      setSelectedAnswers([]);
      setQuizSubmitted(false);
      setAttemptResult(null);
    } catch (err) {
      console.error('Failed to load quiz:', err);
    } finally {
      setLoadingQuiz(false);
    }
  };

  const handleGenerateQuiz = async (regenerate = false) => {
    try {
      setGeneratingQuiz(true);
      const res = await quizApi.generate(resource.id, quizQuestionCount, regenerate);
      setQuiz(res.data || null);
      setCurrentQuizQIndex(0);
      setSelectedAnswers([]);
      setQuizSubmitted(false);
      setAttemptResult(null);
    } catch (err) {
      alert(err.message || 'Failed to generate quiz');
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleSelectQuizOption = (questionIndex, optionIndex) => {
    if (quizSubmitted) return;
    setSelectedAnswers((prev) => {
      const copy = [...prev];
      copy[questionIndex] = optionIndex;
      return copy;
    });
  };

  const handleSubmitQuiz = async () => {
    if (!quiz) return;
    const unansweredCount = quiz.questions.length - selectedAnswers.filter((x) => x !== undefined).length;
    if (unansweredCount > 0) {
      if (!window.confirm(`You have ${unansweredCount} unanswered questions. Submit anyway?`)) {
        return;
      }
    }

    try {
      setSubmittingQuiz(true);
      // Clean undefined answers to -1
      const cleanAnswers = quiz.questions.map((_, i) => selectedAnswers[i] ?? -1);
      const res = await quizApi.submitAttempt(quiz._id, cleanAnswers);
      setAttemptResult(res.data);
      setQuizSubmitted(true);
    } catch (err) {
      alert('Failed to submit quiz attempt');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  async function loadSimilar(id) {
    try {
      setLoadingSimilar(true);
      const res = await resourceApi.getSimilar(id);
      setSimilarResources(res.data || []);
    } catch (err) {
      console.error('Failed to load similar resources:', err);
    } finally {
      setLoadingSimilar(false);
    }
  };

  // --- Handlers ---
  const handleAddHighlight = () => {
    const selectedText = window.getSelection()?.toString();
    if (selectedText && selectedText.trim()) {
      setHighlights([...highlights, { id: Date.now(), text: selectedText.trim() }]);
    } else {
      alert('Select text inside the document first, then tap Highlight!');
    }
  };

  const handleAddNote = (e) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    setSavedNotes([{ id: Date.now(), text: newNoteText.trim(), date: new Date().toLocaleTimeString() }, ...savedNotes]);
    setNewNoteText('');
  };

  const handleDownload = () => {
    if (resolvedPdfUrl) {
      const link = document.createElement('a');
      link.href = resolvedPdfUrl;
      link.target = '_blank';
      link.download = `${resource.title || 'document'}.${isPdf ? 'pdf' : isDocx ? 'docx' : 'txt'}`;
      link.click();
    }
  };

  // --- Status & Progress Updates ---
  const handleStatusChange = async (newStatus) => {
    setStatusVal(newStatus);
    // Auto-set default progress based on status
    let newProgress = progressVal;
    if (newStatus === 'Saved') newProgress = 0;
    if (newStatus === 'Completed') newProgress = 100;
    if (newStatus === 'In Progress' && progressVal === 0) newProgress = 10;
    setProgressVal(newProgress);

    try {
      setUpdatingStatus(true);
      const updated = await updateStatus(resource.id, newStatus, newProgress);
      setResource(updated);
    } catch (err) {
      alert('Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleProgressSliderChange = (e) => {
    const val = parseInt(e.target.value);
    setProgressVal(val);
  };

  const handleProgressSliderSubmit = async () => {
    let nextStatus = statusVal;
    if (progressVal === 0) nextStatus = 'Saved';
    else if (progressVal === 100) nextStatus = 'Completed';
    else if (statusVal === 'Saved' || statusVal === 'Completed') nextStatus = 'In Progress';

    setStatusVal(nextStatus);

    try {
      setUpdatingStatus(true);
      const updated = await updateStatus(resource.id, nextStatus, progressVal);
      setResource(updated);
    } catch (err) {
      alert('Failed to update progress');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // --- AI Tagging / Manual tag edit ---
  const handleTriggerAITagging = async () => {
    try {
      setAnalyzing(true);
      const res = await analyzeResource(resource.id);
      const updated = res.resource || res.data?.resource || res.data;
      if (updated) {
        setResource(updated);
      }
    } catch (err) {
      alert(err.message || 'AI Auto-Tagging failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddTag = async (e) => {
    e.preventDefault();
    const tag = newTagInput.trim().toLowerCase();
    if (!tag) return;
    if (resource.tags?.includes(tag)) {
      setNewTagInput('');
      return;
    }
    const updatedTags = [...(resource.tags || []), tag];
    
    try {
      setUpdatingTags(true);
      const res = await resourceApi.update(resource.id, { ...resource, tags: updatedTags });
      if (res?.data) {
        setResource(res.data);
      }
      setNewTagInput('');
    } catch (err) {
      alert('Failed to add tag');
    } finally {
      setUpdatingTags(false);
    }
  };

  const handleRemoveTag = async (tagToRemove) => {
    const updatedTags = (resource.tags || []).filter((t) => t !== tagToRemove);
    try {
      setUpdatingTags(true);
      const res = await resourceApi.update(resource.id, { ...resource, tags: updatedTags });
      if (res?.data) {
        setResource(res.data);
      }
    } catch (err) {
      alert('Failed to remove tag');
    } finally {
      setUpdatingTags(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-2 sm:p-4 backdrop-blur-md animate-fadeIn">
      <div
        className="flex flex-col w-full h-[94vh] max-w-4xl rounded-[28px] border border-slate-100 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <FileText className="h-5 w-5" />
            </div>
            <div className="truncate">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                {resource.uiCategory || resource.category || 'Document Reader'}
              </span>
              <h2 className="text-sm font-bold text-slate-900 truncate">{resource.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleDownload}
              className="flex h-9 items-center gap-1 px-3 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors"
              title="Download File"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between px-5 py-2 border-b border-slate-100 bg-white text-xs gap-2">
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-full">
            <button
              onClick={() => setActiveTab('reader')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'reader' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Preview
            </button>
            <button
              onClick={() => setActiveTab('insights')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'insights' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              AI Insights
            </button>
            <button
              onClick={() => setActiveTab('learning')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'learning' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Learning & Tools
            </button>
            <button
              onClick={() => setActiveTab('similar')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'similar' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Similar ({similarResources.length})
            </button>
            <button
              onClick={() => setActiveTab('notes')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'notes' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My Notes ({savedNotes.length})
            </button>
          </div>

          {/* Quick Tools */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleAddHighlight}
              className="flex items-center gap-1 text-slate-600 hover:text-blue-600 font-semibold px-2 py-1 rounded-lg hover:bg-slate-50"
            >
              <Highlighter className="h-3.5 w-3.5 text-amber-500" />
              <span className="hidden sm:inline">Highlight</span>
            </button>
            <button
              onClick={() => setBookmarkedPages((p) => (p.includes(1) ? p.filter((x) => x !== 1) : [...p, 1]))}
              className={`flex items-center gap-1 font-semibold px-2 py-1 rounded-lg ${
                bookmarkedPages.includes(1) ? 'text-blue-600 bg-blue-50' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${bookmarkedPages.includes(1) ? 'fill-blue-600' : ''}`} />
              <span className="hidden sm:inline">Bookmark</span>
            </button>
          </div>
        </div>

        {/* Main Content View */}
        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4">
          {/* TAB 1: PREVIEW */}
          {activeTab === 'reader' && (
            <div className="relative mx-auto max-w-3xl rounded-2xl bg-white p-4 shadow-sm border border-slate-200 min-h-[450px]">
              {isPdf && resolvedPdfUrl ? (
                <div className="relative w-full h-[65vh] rounded-xl overflow-hidden bg-slate-50">
                  {isLoadingPdf && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 backdrop-blur-xs z-10 space-y-2">
                      <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
                      <p className="text-xs font-bold text-slate-600">Loading document preview...</p>
                    </div>
                  )}

                  {hasPdfError ? (
                    <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-3">
                      <AlertCircle className="h-10 w-10 text-rose-500" />
                      <h3 className="text-sm font-bold text-slate-800">Preview Could Not Be Rendered</h3>
                      <p className="text-xs text-slate-500 max-w-md">
                        The PDF file could not be displayed directly inside the iframe viewer. You can open or download it directly.
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setHasPdfError(false);
                            setIsLoadingPdf(true);
                          }}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 hover:bg-slate-200"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Retry Load
                        </button>
                        <a
                          href={resolvedPdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Open Direct Link
                        </a>
                      </div>
                    </div>
                  ) : (
                    <iframe
                      src={resolvedPdfUrl}
                      onLoad={() => setIsLoadingPdf(false)}
                      onError={() => {
                        setIsLoadingPdf(false);
                        setHasPdfError(true);
                      }}
                      className="w-full h-full rounded-xl border-0"
                      title="PDF Document Viewer"
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-xs text-slate-700 leading-relaxed p-4">
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 text-blue-900 font-medium">
                    <p className="font-bold text-sm mb-1">{resource.title}</p>
                    <p className="text-xs text-blue-700">{resource.description || 'Saved document notes'}</p>
                  </div>

                  {resource.notesContent ? (
                    <div className="whitespace-pre-wrap font-mono bg-slate-50 p-4 rounded-xl border border-slate-200">
                      {resource.notesContent}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="font-semibold text-slate-900">Resource Notes</p>
                      <p>
                        Saved under <span className="font-bold text-blue-600">{resource.uiCategory || resource.category}</span>.
                      </p>
                      {resolvedPdfUrl && (
                        <div className="pt-2">
                          <a
                            href={resolvedPdfUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-blue-600 font-bold hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Open file link →
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Highlights section */}
                  {highlights.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-slate-100 space-y-2">
                      <h4 className="font-bold text-amber-700 text-xs flex items-center gap-1">
                        <Highlighter className="h-3.5 w-3.5" /> Highlighted Sections
                      </h4>
                      <div className="space-y-1.5">
                        {highlights.map((h) => (
                          <div key={h.id} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 italic text-[11px]">
                            "{h.text}"
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: AI INSIGHTS & TAGGING */}
          {activeTab === 'insights' && (
            <div className="mx-auto max-w-2xl space-y-5">
              {/* Auto-Tagging Header Banner */}
              <div className="rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5 shadow-xs flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-slate-800">AI Auto-Tagging & Classification</h3>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                    Instantly extract standard metadata, subject category, difficulty grade, and specific topic chips using Google Gemini AI.
                  </p>
                  <button
                    onClick={handleTriggerAITagging}
                    disabled={analyzing}
                    className="mt-3.5 inline-flex h-9 items-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-70"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Analyzing resource...</span>
                      </>
                    ) : (
                      <>
                        <BrainCircuit className="h-3.5 w-3.5" />
                        <span>{resource.aiTagsGenerated ? 'Re-Analyze Resource' : 'Analyze Resource'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Tagging Metadata Display Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-3.5">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Classification</h4>
                  
                  <div className="space-y-3">
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold uppercase block">Subject Name</span>
                      <span className="text-xs font-bold text-slate-800">
                        {resource.aiSubject || <span className="text-slate-300 font-normal italic">Not classified</span>}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold uppercase block">Difficulty Level</span>
                      {resource.aiDifficulty ? (
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 mt-0.5 text-[10px] font-bold ${
                          resource.aiDifficulty === 'Beginner' ? 'bg-emerald-50 text-emerald-700' :
                          resource.aiDifficulty === 'Intermediate' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {resource.aiDifficulty}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300 italic">Not classified</span>
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold uppercase block">Content Type</span>
                      <span className="text-xs font-bold text-slate-800">
                        {resource.aiContentType || <span className="text-slate-300 font-normal italic">Not classified</span>}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sub-Topics Card */}
                <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-3">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Identified Sub-Topics</h4>
                  
                  <div className="flex flex-wrap gap-1.5">
                    {resource.aiTopics && resource.aiTopics.length > 0 ? (
                      resource.aiTopics.map((topic, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 border border-indigo-100/50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                          <CornerDownRight className="h-3 w-3 text-indigo-400" />
                          {topic}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400 italic py-2">No key topics identified yet. Run analysis to extract.</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tags Editor Card */}
              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Resource Tags ({resource.tags?.length || 0})</h4>
                  {updatingTags && <Loader2 className="h-3.5 w-3.5 text-blue-600 animate-spin" />}
                </div>

                <div className="flex flex-wrap gap-1.5 border border-slate-150 rounded-2xl p-3 bg-slate-50/50 min-h-[48px]">
                  {resource.tags && resource.tags.length > 0 ? (
                    resource.tags.map((tag) => (
                      <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="h-4 w-4 inline-flex items-center justify-center rounded-full hover:bg-slate-300 text-slate-500 hover:text-slate-700"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">No tags added yet.</span>
                  )}
                </div>

                {/* Tag Input Form */}
                <form onSubmit={handleAddTag} className="flex gap-2">
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    placeholder="Enter custom tag (e.g. queue, sliding-window)"
                    className="flex-1 h-10 px-4 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-500 focus:bg-white"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-slate-800 text-white font-bold text-xs hover:bg-slate-900 inline-flex items-center gap-1.5"
                  >
                    <Plus className="h-4.5 w-4.5" />
                    <span>Add</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: LEARNING & STUDY TOOLS */}
          {activeTab === 'learning' && (
            <div className="mx-auto max-w-3xl space-y-4">
              {/* Learning tools horizontal switcher */}
              <div className="flex border-b border-slate-150 pb-px gap-4">
                <button
                  onClick={() => setLearningSubTab('status')}
                  className={`pb-2.5 text-xs font-bold relative transition-all ${
                    learningSubTab === 'status' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  Learning Progress
                  {learningSubTab === 'status' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
                </button>
                <button
                  onClick={() => setLearningSubTab('flashcards')}
                  className={`pb-2.5 text-xs font-bold relative transition-all ${
                    learningSubTab === 'flashcards' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  AI Flashcards ({flashcards.length})
                  {learningSubTab === 'flashcards' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
                </button>
                <button
                  onClick={() => setLearningSubTab('quiz')}
                  className={`pb-2.5 text-xs font-bold relative transition-all ${
                    learningSubTab === 'quiz' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  AI Quizzes
                  {learningSubTab === 'quiz' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
                </button>
              </div>

              {/* Sub-view: Learning Status Tracking */}
              {learningSubTab === 'status' && (
                <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-6">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      <BookOpen className="h-4.5 w-4.5 text-blue-600" />
                      Track Study Progress
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">Keep tabs on where you stand with this academic file or note.</p>
                  </div>

                  {/* Status Selection Buttons */}
                  <div className="space-y-2">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Set Resource Status</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {['Saved', 'In Progress', 'Completed', 'Review Later'].map((st) => {
                        const isSel = statusVal === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleStatusChange(st)}
                            disabled={updatingStatus}
                            className={`h-11 rounded-xl font-bold text-xs border transition-all ${
                              isSel
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-500/10'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reading / Study Progress Percentage Slider */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Progress Percentage</span>
                      <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full">{progressVal}%</span>
                    </div>

                    <div className="flex items-center gap-4">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={progressVal}
                        onChange={handleProgressSliderChange}
                        disabled={updatingStatus}
                        className="flex-1 accent-blue-600 h-2 bg-slate-100 rounded-lg cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={handleProgressSliderSubmit}
                        disabled={updatingStatus}
                        className="h-9 px-4 bg-slate-800 text-white rounded-xl font-semibold text-xs hover:bg-slate-900 transition-colors inline-flex items-center gap-1"
                      >
                        {updatingStatus && <Loader2 className="h-3 w-3 animate-spin" />}
                        Save Progress
                      </button>
                    </div>
                  </div>

                  {/* Dates Card */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 text-xs">
                    <div className="bg-slate-50 p-3 rounded-xl">
                      <span className="text-[9px] text-slate-400 font-bold block">STARTED STUDY</span>
                      <span className="font-semibold text-slate-700">
                        {resource.startedAt ? new Date(resource.startedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-xl">
                      <span className="text-[9px] text-slate-400 font-bold block">COMPLETED</span>
                      <span className="font-semibold text-slate-700">
                        {resource.completedAt ? new Date(resource.completedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-xl">
                      <span className="text-[9px] text-slate-400 font-bold block">LAST REVIEWED</span>
                      <span className="font-semibold text-slate-700">
                        {resource.lastReviewedAt ? new Date(resource.lastReviewedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-view: AI Flashcards */}
              {learningSubTab === 'flashcards' && (
                <div className="space-y-4">
                  {loadingFlashcards ? (
                    <div className="flex flex-col items-center justify-center py-16 bg-white border border-slate-100 rounded-2xl shadow-sm space-y-2">
                      <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
                      <p className="text-xs font-semibold text-slate-600">Loading flashcards...</p>
                    </div>
                  ) : flashcards.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center space-y-4 shadow-sm">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                        <BrainCircuit className="h-6 w-6" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-slate-800">Generate Revision Flashcards</h3>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                          Gemini can read this file and instantly generate interactive Q&A flashcards for quick revision.
                        </p>
                      </div>

                      <div className="flex justify-center items-center gap-3 pt-2">
                        <select
                          value={flashcardCount}
                          onChange={(e) => setFlashcardCount(parseInt(e.target.value))}
                          className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800"
                        >
                          <option value="5">5 Flashcards</option>
                          <option value="10">10 Flashcards</option>
                          <option value="15">15 Flashcards</option>
                          <option value="20">20 Flashcards</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleGenerateFlashcards(false)}
                          disabled={generatingFlashcards}
                          className="h-10 px-5 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5"
                        >
                          {generatingFlashcards ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Generating...</span>
                            </>
                          ) : (
                            <span>Create Flashcards</span>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    // Interactive Flashcard Study Panel
                    <div className="space-y-4">
                      {/* Active Flashcard Container */}
                      <div
                        onClick={() => setIsFlipped(!isFlipped)}
                        className={`relative w-full min-h-[220px] rounded-2xl bg-white border border-slate-100 shadow-md p-6 flex flex-col justify-between cursor-pointer transition-all duration-300 select-none ${
                          isFlipped ? 'border-indigo-200 bg-indigo-50/10' : 'hover:border-blue-200'
                        }`}
                      >
                        <div className="flex items-center justify-between border-b border-dashed border-slate-100 pb-2.5">
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                            {flashcards[currentCardIndex]?.topic || 'General Topic'}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            {isFlipped ? 'SHOWING ANSWER' : 'TAP TO REVEAL'}
                          </span>
                        </div>

                        <div className="flex-1 flex items-center justify-center text-center px-4 py-6">
                          {isFlipped ? (
                            <p className="text-sm font-medium text-slate-800 leading-relaxed">
                              {flashcards[currentCardIndex]?.answer}
                            </p>
                          ) : (
                            <h3 className="text-base font-bold text-slate-900 leading-snug">
                              {flashcards[currentCardIndex]?.question}
                            </h3>
                          )}
                        </div>

                        <div className="flex justify-between items-center border-t border-dashed border-slate-100 pt-2 text-[10px] font-semibold text-slate-400">
                          <span>Difficulty: {flashcards[currentCardIndex]?.difficulty || 'Medium'}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteFlashcard(flashcards[currentCardIndex]._id);
                            }}
                            className="text-rose-600 hover:text-rose-800 inline-flex items-center gap-0.5"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </div>

                      {/* Study Controls */}
                      <div className="flex items-center justify-between px-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setIsFlipped(false);
                              setCurrentCardIndex((i) => Math.max(i - 1, 0));
                            }}
                            disabled={currentCardIndex === 0}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                          >
                            <ChevronLeft className="h-5 w-5" />
                          </button>
                          <span className="text-xs font-bold text-slate-500 px-2">
                            {currentCardIndex + 1} / {flashcards.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setIsFlipped(false);
                              setCurrentCardIndex((i) => Math.min(i + 1, flashcards.length - 1));
                            }}
                            disabled={currentCardIndex === flashcards.length - 1}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                          >
                            <ChevronRight className="h-5 w-5" />
                          </button>
                        </div>

                        {/* Know it / Review again feedback options */}
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsFlipped(false);
                              if (currentCardIndex < flashcards.length - 1) {
                                setCurrentCardIndex((i) => i + 1);
                              }
                            }}
                            className="h-8.5 px-3 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-50 shadow-xs"
                          >
                            Review Again
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsFlipped(false);
                              if (currentCardIndex < flashcards.length - 1) {
                                setCurrentCardIndex((i) => i + 1);
                              } else {
                                alert('Great job! You have reviewed all flashcards.');
                              }
                            }}
                            className="h-8.5 px-3 rounded-lg bg-emerald-600 text-[11px] font-bold text-white hover:bg-emerald-700 shadow-xs"
                          >
                            Know It ✓
                          </button>
                        </div>
                      </div>

                      {/* Options / Regeneration */}
                      <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                        <select
                          value={flashcardCount}
                          onChange={(e) => setFlashcardCount(parseInt(e.target.value))}
                          className="h-9 px-2 rounded-xl border border-slate-200 bg-white"
                        >
                          <option value="5">5 Cards</option>
                          <option value="10">10 Cards</option>
                          <option value="15">15 Cards</option>
                          <option value="20">20 Cards</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleGenerateFlashcards(true)}
                          disabled={generatingFlashcards}
                          className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1"
                        >
                          {generatingFlashcards ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          <span>Regenerate Deck</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-view: AI Quiz */}
              {learningSubTab === 'quiz' && (
                <div className="space-y-4">
                  {loadingQuiz ? (
                    <div className="flex flex-col items-center justify-center py-16 bg-white border border-slate-100 rounded-2xl shadow-sm space-y-2">
                      <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
                      <p className="text-xs font-semibold text-slate-600">Loading quiz...</p>
                    </div>
                  ) : !quiz ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center space-y-4 shadow-sm">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                        <Award className="h-6 w-6" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-slate-800">Generate AI Study Quiz</h3>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                          Generate dynamic multiple-choice quizzes complete with score analysis, explanations, and review topics.
                        </p>
                      </div>

                      <div className="flex justify-center items-center gap-3 pt-2">
                        <select
                          value={quizQuestionCount}
                          onChange={(e) => setQuizQuestionCount(parseInt(e.target.value))}
                          className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800"
                        >
                          <option value="5">5 Questions</option>
                          <option value="10">10 Questions</option>
                          <option value="15">15 Questions</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleGenerateQuiz(false)}
                          disabled={generatingQuiz}
                          className="h-10 px-5 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5"
                        >
                          {generatingQuiz ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Generating...</span>
                            </>
                          ) : (
                            <span>Generate Quiz</span>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : !quizSubmitted ? (
                    // Quiz execution mode
                    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm space-y-5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">{quiz.title}</h4>
                        <span className="text-xs font-bold text-blue-600">
                          Q {currentQuizQIndex + 1} of {quiz.questions.length}
                        </span>
                      </div>

                      {/* Question */}
                      <h3 className="text-sm font-bold text-slate-800 leading-snug">
                        {quiz.questions[currentQuizQIndex]?.question}
                      </h3>

                      {/* Options */}
                      <div className="space-y-2">
                        {quiz.questions[currentQuizQIndex]?.options.map((option, idx) => {
                          const isSelected = selectedAnswers[currentQuizQIndex] === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleSelectQuizOption(currentQuizQIndex, idx)}
                              className={`w-full text-left p-4 rounded-xl border text-xs font-medium transition-all ${
                                isSelected
                                  ? 'bg-blue-50 border-blue-500 text-blue-800 font-bold shadow-sm'
                                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                              }`}
                            >
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white border mr-3 text-[10px] font-bold text-slate-500">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              {option}
                            </button>
                          );
                        })}
                      </div>

                      {/* Navigation buttons */}
                      <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setCurrentQuizQIndex((i) => Math.max(i - 1, 0))}
                          disabled={currentQuizQIndex === 0}
                          className="h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-bold hover:bg-slate-50 disabled:opacity-50"
                        >
                          Previous
                        </button>

                        {currentQuizQIndex < quiz.questions.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => setCurrentQuizQIndex((i) => i + 1)}
                            className="h-9 px-4 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900"
                          >
                            Next Question
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSubmitQuiz}
                            disabled={submittingQuiz}
                            className="h-9 px-5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 inline-flex items-center gap-1"
                          >
                            {submittingQuiz && <Loader2 className="h-3 w-3 animate-spin" />}
                            Submit Quiz
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    // Quiz Result screen
                    <div className="space-y-4">
                      {/* Overview result card */}
                      <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-5">
                        <div className="space-y-1.5 text-center sm:text-left">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quiz Completed</span>
                          <h3 className="text-xl font-black text-slate-850">Accuracy & Score</h3>
                          
                          {attemptResult?.topicsToReview && attemptResult.topicsToReview.length > 0 && (
                            <div className="pt-2">
                              <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider block">Topics to Review:</span>
                              <div className="flex flex-wrap gap-1.5 mt-1 justify-center sm:justify-start">
                                {attemptResult.topicsToReview.map((t, idx) => (
                                  <span key={idx} className="inline-flex rounded-full bg-rose-50 border border-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                    {t}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Radial accuracy badge */}
                        <div className="flex flex-col items-center justify-center h-28 w-28 shrink-0 rounded-full border-4 border-blue-100 bg-blue-50/50">
                          <span className="text-2xl font-black text-blue-700">{attemptResult?.score} / {attemptResult?.total}</span>
                          <span className="text-[10px] font-bold text-blue-500">{attemptResult?.accuracy}% Accurate</span>
                        </div>
                      </div>

                      {/* Question review accordion list */}
                      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xs space-y-4">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Answer Key & Explanation</h4>
                        
                        <div className="space-y-4 divide-y divide-slate-100">
                          {attemptResult?.results.map((q, idx) => {
                            const hasSelection = q.selectedAnswer >= 0;
                            return (
                              <div key={idx} className={`pt-3 ${idx === 0 ? '' : 'pt-4'}`}>
                                <div className="flex items-start gap-2.5">
                                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full mt-0.5 text-[10px] font-bold ${
                                    q.isCorrect ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}>
                                    {idx + 1}
                                  </span>
                                  <div className="space-y-2 flex-1">
                                    <p className="text-xs font-bold text-slate-800">{q.question}</p>
                                    
                                    <div className="space-y-1 bg-slate-50/50 p-3 rounded-xl border border-slate-100 text-xs">
                                      <p className="text-[11px] leading-relaxed">
                                        <span className="font-bold block mb-0.5">Your selection:</span>
                                        {hasSelection ? (
                                          <span className={q.isCorrect ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                                            Option {String.fromCharCode(65 + q.selectedAnswer)}
                                          </span>
                                        ) : (
                                          <span className="text-slate-400 italic">Unanswered</span>
                                        )}
                                      </p>
                                      
                                      <p className="text-[11px] leading-relaxed mt-1">
                                        <span className="font-bold block mb-0.5">Correct option:</span>
                                        <span className="text-emerald-700 font-bold">
                                          Option {String.fromCharCode(65 + q.correctAnswer)}
                                        </span>
                                      </p>

                                      {q.explanation && (
                                        <p className="text-[11px] text-slate-500 leading-relaxed mt-1.5 border-t border-slate-200/60 pt-1.5 italic">
                                          <span className="font-bold text-slate-600 not-italic block mb-0.5">Explanation:</span>
                                          {q.explanation}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Retry panel */}
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={() => handleGenerateQuiz(true)}
                          className="h-10 px-5 bg-slate-800 text-white rounded-xl font-bold text-xs hover:bg-slate-900 inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Generate New Quiz</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SIMILAR RESOURCES */}
          {activeTab === 'similar' && (
            <div className="mx-auto max-w-2xl space-y-4">
              <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <Activity className="h-4.5 w-4.5 text-blue-600" />
                  Semantic & Exact Duplicates
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  We look at links, file content hashes, and text terms to pinpoint potential duplicate notes in your library.
                </p>
              </div>

              {loadingSimilar ? (
                <div className="flex justify-center items-center py-12">
                  <Loader2 className="h-6 w-6 text-blue-600 animate-spin" />
                </div>
              ) : similarResources.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
                  No duplicate or highly similar resources found in your study workspace.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {similarResources.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-100 bg-white p-4.5 shadow-sm hover:border-blue-100 transition-all flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold ${
                            item.similarity >= 80 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {item.similarity}% match
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold">{item.category}</span>
                        </div>
                        <h4 className="text-xs font-bold text-slate-850 leading-snug">{item.title}</h4>
                      </div>

                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-blue-50 px-3 text-[10px] font-bold text-blue-600 hover:bg-blue-100 shrink-0"
                      >
                        <span>Open Link</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: MY NOTES */}
          {activeTab === 'notes' && (
            <div className="mx-auto max-w-2xl space-y-4">
              <form onSubmit={handleAddNote} className="space-y-2">
                <textarea
                  rows="3"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Add a personal note or revision keypoint for this resource..."
                  className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-xs outline-none focus:border-blue-500 shadow-sm"
                />
                <button
                  type="submit"
                  className="flex h-10 items-center justify-center gap-1.5 px-4 rounded-xl bg-blue-600 text-white font-bold text-xs shadow-sm hover:bg-blue-700"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Save Note
                </button>
              </form>

              <div className="space-y-3 pt-2">
                {savedNotes.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">No personal notes added yet.</div>
                ) : (
                  savedNotes.map((n) => (
                    <div key={n.id} className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
                      <p className="text-xs text-slate-800 leading-relaxed">{n.text}</p>
                      <span className="text-[10px] text-slate-400 font-medium block">{n.date}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
