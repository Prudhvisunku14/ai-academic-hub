import React, { useEffect, useMemo, useState } from 'react';
import { X, Plus, Save, Upload, Link as LinkIcon, Image as ImageIcon, FileText, Loader2 } from 'lucide-react';
import { CATEGORIES, BACKEND_CATEGORY_MAP, detectPlatformFromUrl } from '../lib/constants';
import { uploadApi } from '../lib/api';

const initialValues = {
  title: '',
  link: '',
  category: 'GitHub',
  description: '',
  tags: '',
  fileData: null,
  fileUrl: '',
  fileName: '',
  fileSize: '',
  thumbnail: null,
  notesContent: '',
};

export default function ResourceFormModal({
  isOpen,
  resource,
  onClose,
  onSubmit,
  saving,
}) {
  const [formValues, setFormValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  const isEditing = useMemo(() => Boolean(resource?.id), [resource]);

  useEffect(() => {
    if (!isOpen) return;

    if (resource) {
      setFormValues({
        title: resource.title || '',
        link: resource.link || '',
        category: resource.category || 'GitHub',
        description: resource.description || '',
        tags: (resource.tags || []).join(', '),
        fileData: resource.fileData || null,
        fileUrl: resource.fileUrl || resource.link || '',
        fileName: resource.fileName || '',
        fileSize: resource.fileSize || '',
        thumbnail: resource.thumbnail || null,
        notesContent: resource.notesContent || '',
      });
      setErrors({});
      return;
    }

    setFormValues(initialValues);
    setErrors({});
  }, [isOpen, resource]);

  const validate = () => {
    const nextErrors = {};

    if (!formValues.title.trim()) nextErrors.title = 'Title is required';
    if (!formValues.link.trim() && !formValues.fileUrl) {
      nextErrors.link = 'Link URL or Uploaded Document is required';
    } else if (formValues.link.trim()) {
      try {
        new URL(formValues.link);
      } catch {
        nextErrors.link = 'Please enter a valid URL (starting with http:// or https://)';
      }
    }
    if (!formValues.category) nextErrors.category = 'Category is required';

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleChange = (field, value) => {
    setFormValues((current) => {
      const next = { ...current, [field]: value };

      if (field === 'link' && value) {
        const detected = detectPlatformFromUrl(value);
        if (detected) {
          next.category = detected;
        }
      }
      return next;
    });
  };

  const handleFileUpload = (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      if (type === 'document') {
        try {
          setIsUploadingFile(true);
          const base64Data = reader.result;

          // Upload to backend static storage
          const uploadRes = await uploadApi.uploadFile(base64Data, file.name);

          if (uploadRes && uploadRes.fileUrl) {
            setFormValues((prev) => ({
              ...prev,
              fileData: base64Data,
              fileUrl: uploadRes.fileUrl,
              fileName: uploadRes.fileName,
              fileSize: uploadRes.fileSize,
              link: uploadRes.fileUrl, // Store real static HTTP URL
              title: prev.title || file.name.replace(/\.[^/.]+$/, ''),
              category: file.name.endsWith('.pdf') ? 'PDF Notes' : file.name.endsWith('.docx') ? 'DOCX Notes' : 'Notes',
            }));
          }
        } catch (err) {
          console.error('File upload failed:', err);
          alert('Failed to upload file to backend server. Using local fallback.');
        } finally {
          setIsUploadingFile(false);
        }
      } else if (type === 'thumbnail') {
        setFormValues((prev) => ({ ...prev, thumbnail: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validate()) return;

    const backendCategory = BACKEND_CATEGORY_MAP[formValues.category] || 'Other';

    const payload = {
      title: formValues.title.trim(),
      link: formValues.fileUrl || formValues.link.trim(),
      category: backendCategory,
      description: formValues.description.trim() || `Saved resource under ${formValues.category}`,
      tags: formValues.tags,
      // File metadata
      uiCategory: formValues.category,
      fileUrl: formValues.fileUrl || formValues.link,
      fileName: formValues.fileName,
      fileSize: formValues.fileSize,
      fileData: formValues.fileData,
      thumbnail: formValues.thumbnail,
      notesContent: formValues.notesContent,
    };

    await onSubmit(payload);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-h-[92vh] overflow-y-auto rounded-t-[24px] border border-slate-100 bg-white shadow-2xl transition-all duration-300 sm:max-w-md sm:rounded-[24px] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-slate-200 sm:hidden" />

        {/* Modal Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {isEditing ? 'Update Entry' : 'New Resource'}
            </p>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {isEditing ? 'Edit Saved Resource' : 'Capture Knowledge & Notes'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Resource Link URL */}
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <LinkIcon className="h-3.5 w-3.5 text-blue-600" />
              Resource URL (Paste link for auto platform detection)
            </span>
            <input
              type="url"
              value={formValues.link}
              onChange={(event) => handleChange('link', event.target.value)}
              placeholder="e.g. https://github.com/reactjs/react or https://instagram.com/..."
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
            {errors.link && <p className="text-[10px] font-semibold text-rose-500">{errors.link}</p>}
          </label>

          {/* Title */}
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700">Resource Title *</span>
            <input
              type="text"
              required
              value={formValues.title}
              onChange={(event) => handleChange('title', event.target.value)}
              placeholder="e.g. Dynamic Programming Notes & Guide"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
            {errors.title && <p className="text-[10px] font-semibold text-rose-500">{errors.title}</p>}
          </label>

          {/* Category / Platform Dropdown */}
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700">Platform / Resource Type</span>
            <select
              value={formValues.category}
              onChange={(event) => handleChange('category', event.target.value)}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          {/* File Attachment Dropzones */}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col items-center justify-center p-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 hover:bg-blue-50/50 cursor-pointer transition-all">
              {isUploadingFile ? (
                <Loader2 className="h-4 w-4 text-blue-600 mb-1 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 text-blue-600 mb-1" />
              )}
              <span className="text-[11px] font-bold text-slate-700 text-center">
                {isUploadingFile
                  ? 'Uploading to server...'
                  : formValues.fileUrl
                  ? 'PDF Uploaded ✓'
                  : 'Upload PDF/Doc'}
              </span>
              <input type="file" accept=".pdf,.docx,.doc,.md,.txt" onChange={(e) => handleFileUpload(e, 'document')} className="hidden" />
            </label>

            <label className="flex flex-col items-center justify-center p-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 hover:bg-blue-50/50 cursor-pointer transition-all">
              <ImageIcon className="h-4 w-4 text-purple-600 mb-1" />
              <span className="text-[11px] font-bold text-slate-700 text-center">
                {formValues.thumbnail ? 'Image Uploaded ✓' : 'Add Cover Image'}
              </span>
              <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, 'thumbnail')} className="hidden" />
            </label>
          </div>

          {/* Description */}
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700">Description</span>
            <textarea
              rows="3"
              value={formValues.description}
              onChange={(event) => handleChange('description', event.target.value)}
              placeholder="Context or notes about why this resource is useful..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white resize-none"
            />
          </label>

          {/* Tags */}
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700">Tags / Topics (comma-separated)</span>
            <input
              type="text"
              value={formValues.tags}
              onChange={(event) => handleChange('tags', event.target.value)}
              placeholder="e.g. react, os, interview-prep"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
          </label>

          {/* Submit Actions */}
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="submit"
              disabled={saving || isUploadingFile}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-xs font-bold text-white shadow-md shadow-blue-500/20 hover:bg-blue-700 transition-colors disabled:opacity-75"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : isEditing ? 'Update Resource' : 'Save Resource'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-12 w-full items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
