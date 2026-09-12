import React, { useCallback } from 'react';
import { Upload, FileText, X } from 'lucide-react';

export default function FileDropzone({ onFile, uploadedDocument, uploading, onClear }) {
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef(null);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file && file.type === 'application/pdf') {
        onFile(file);
      }
    },
    [onFile],
  );

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
    e.target.value = '';
  };

  if (uploadedDocument?.document_id) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-800">
            <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 truncate">
              {uploadedDocument.title || 'PDF Uploaded'}
            </p>
            <p className="text-[10px] text-emerald-500 dark:text-emerald-500 font-mono truncate">
              ID: {uploadedDocument.document_id?.slice(0, 16)}...
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="shrink-0 rounded-lg p-1.5 text-emerald-500 hover:bg-emerald-100 dark:hover:bg-emerald-800 transition-colors"
          aria-label="Remove uploaded file"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-all ${
        dragging
          ? 'border-blue-400 bg-blue-50 dark:border-blue-500 dark:bg-blue-900/20'
          : 'border-slate-200 dark:border-slate-600 bg-slate-50/50 dark:bg-slate-800/50 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-900/10'
      }`}
    >
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${dragging ? 'bg-blue-100 dark:bg-blue-800' : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600'}`}>
        {uploading ? (
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
        ) : (
          <Upload className={`h-4 w-4 ${dragging ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`} />
        )}
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {uploading ? 'Uploading PDF…' : dragging ? 'Drop to upload' : 'Upload PDF'}
        </p>
        <p className="text-[10px] text-slate-400 dark:text-slate-500">
          {uploading ? 'Please wait' : 'Drag & drop or click to browse'}
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}
