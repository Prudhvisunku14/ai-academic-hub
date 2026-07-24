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
  RefreshCw
} from 'lucide-react';

export default function PDFNotesViewerModal({ resource, isOpen, onClose }) {
  const [highlights, setHighlights] = useState([]);
  const [newNoteText, setNewNoteText] = useState('');
  const [savedNotes, setSavedNotes] = useState([]);
  const [bookmarkedPages, setBookmarkedPages] = useState([1]);
  const [activeTab, setActiveTab] = useState('reader');
  const [isLoadingPdf, setIsLoadingPdf] = useState(true);
  const [hasPdfError, setHasPdfError] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsLoadingPdf(true);
      setHasPdfError(false);
    }
  }, [isOpen, resource]);

  if (!isOpen || !resource) return null;

  // Resolve valid public HTTP URL
  const rawUrl = resource.fileUrl || resource.link || '';
  const isLocalPlaceholder = rawUrl.includes('local-file') || rawUrl.includes('file-attachment');

  const resolvedPdfUrl = isLocalPlaceholder && resource.fileData
    ? resource.fileData
    : rawUrl;

  const isPdf =
    resource.category?.includes('PDF') ||
    resource.uiCategory?.includes('PDF') ||
    resolvedPdfUrl.toLowerCase().includes('.pdf') ||
    resolvedPdfUrl.startsWith('data:application/pdf');

  const isDocx = resource.category?.includes('DOCX') || resource.uiCategory?.includes('DOCX');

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

        {/* Toolbar Bar */}
        <div className="flex items-center justify-between px-5 py-2 border-b border-slate-100 bg-white text-xs gap-2">
          {/* Sub Tab Switcher */}
          <div className="flex gap-1 bg-slate-100 p-1 rounded-full">
            <button
              onClick={() => setActiveTab('reader')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'reader' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              Preview Document
            </button>
            <button
              onClick={() => setActiveTab('notes')}
              className={`px-3 py-1 rounded-full font-semibold transition-all ${
                activeTab === 'notes' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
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
        <div className="flex-1 overflow-y-auto bg-slate-100/50 p-4">
          {activeTab === 'reader' && (
            <div className="relative mx-auto max-w-3xl rounded-2xl bg-white p-4 shadow-sm border border-slate-200 min-h-[450px]">
              {/* PDF Previewer with Loading & Retry handling */}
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
