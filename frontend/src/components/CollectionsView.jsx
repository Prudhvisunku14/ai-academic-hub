import React, { useState, useMemo } from 'react';
import {
  Folder, Plus, BookOpen, Layers, Trash2, ArrowLeft,
  Search, Tag, Sparkles, FolderPlus, FileText, ChevronRight,
  ExternalLink, CheckCircle, Clock, ListTodo
} from 'lucide-react';
import { DEFAULT_COLLECTIONS } from '../lib/constants';
import PlatformIcon from './PlatformIcon';

// Color themes for collection folders
const FOLDER_THEMES = [
  { bg: 'from-blue-600 to-indigo-700', badge: 'bg-blue-500/20 text-blue-100', iconBg: 'bg-blue-500/30' },
  { bg: 'from-purple-600 to-pink-600', badge: 'bg-purple-500/20 text-purple-100', iconBg: 'bg-purple-500/30' },
  { bg: 'from-emerald-600 to-teal-700', badge: 'bg-emerald-500/20 text-emerald-100', iconBg: 'bg-emerald-500/30' },
  { bg: 'from-amber-500 to-orange-600', badge: 'bg-amber-500/20 text-amber-100', iconBg: 'bg-amber-500/30' },
  { bg: 'from-rose-600 to-red-700', badge: 'bg-rose-500/20 text-rose-100', iconBg: 'bg-rose-500/30' },
  { bg: 'from-cyan-600 to-blue-700', badge: 'bg-cyan-500/20 text-cyan-100', iconBg: 'bg-cyan-500/30' },
];

export default function CollectionsView({ resources, onEdit, onDelete, onViewDoc }) {
  const [collections, setCollections] = useState(() => {
    const saved = localStorage.getItem('academic_hub_collections');
    return saved ? JSON.parse(saved) : DEFAULT_COLLECTIONS;
  });

  const [activeCollection, setActiveCollection] = useState(null); // null = Folder Grid view, string = Folder Detail
  const [collectionQuery, setCollectionQuery] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const saveCollectionsToStorage = (updated) => {
    setCollections(updated);
    localStorage.setItem('academic_hub_collections', JSON.stringify(updated));
  };

  const handleCreateCollection = (e) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    const trimmed = newCollectionName.trim();
    if (!collections.includes(trimmed)) {
      const next = [...collections, trimmed];
      saveCollectionsToStorage(next);
      setActiveCollection(trimmed);
    }
    setNewCollectionName('');
    setShowAddModal(false);
  };

  const handleDeleteCollection = (name) => {
    if (window.confirm(`Delete collection "${name}"?`)) {
      const next = collections.filter((c) => c !== name);
      saveCollectionsToStorage(next);
      if (activeCollection === name) setActiveCollection(null);
    }
  };

  // Helper to calculate resources matching a collection name
  const getCollectionItems = (colName) => {
    if (colName === 'All') return resources;
    const lowerCol = colName.toLowerCase();
    return resources.filter((r) => {
      const tagMatch = (r.tags || []).some((t) => t.toLowerCase().includes(lowerCol));
      const titleMatch = r.title?.toLowerCase().includes(lowerCol);
      const categoryMatch = r.category?.toLowerCase().includes(lowerCol);
      const descMatch = r.description?.toLowerCase().includes(lowerCol);
      return tagMatch || titleMatch || categoryMatch || descMatch;
    });
  };

  // Filter items in active collection detail view
  const activeItems = useMemo(() => {
    if (!activeCollection) return [];
    const items = getCollectionItems(activeCollection);
    if (!collectionQuery.trim()) return items;
    const q = collectionQuery.toLowerCase();
    return items.filter(
      (r) =>
        r.title?.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  }, [activeCollection, collectionQuery, resources]);

  // Calculate folder stats
  const folderStats = useMemo(() => {
    const total = activeItems.length;
    const inProgress = activeItems.filter((r) => r.status === 'In Progress').length;
    const completed = activeItems.filter((r) => r.status === 'Completed').length;
    return { total, inProgress, completed };
  }, [activeItems]);

  return (
    <div className="space-y-4 px-4 pb-6">
      {/* ── HEADER BANNER ───────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-purple-700 p-5 text-white shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 text-white shadow-inner">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-tight">Subject Collections</h2>
              <p className="text-[11px] text-blue-100">
                {collections.length} organized topic workspaces
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-blue-700 shadow-md hover:bg-blue-50 active:scale-95 transition-all"
          >
            <FolderPlus className="h-4 w-4 text-blue-600" />
            <span>New Folder</span>
          </button>
        </div>
      </div>

      {/* ── MODE 1: FOLDER GRID OVERVIEW ────────────────────── */}
      {!activeCollection && (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Browse Workspaces ({collections.length + 1})
            </h3>
            <span className="text-[10px] font-semibold text-slate-400">Tap a folder to open</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* "All Resources" Master Folder Card */}
            <div
              onClick={() => setActiveCollection('All')}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform">
                  <Folder className="h-5 w-5 fill-blue-600/20" />
                </div>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-600">
                  {resources.length} items
                </span>
              </div>
              <div className="mt-4">
                <h4 className="text-xs font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors">
                  All Resources
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">Master library catalog</p>
              </div>
            </div>

            {/* Individual Subject Collections */}
            {collections.map((colName, index) => {
              const items = getCollectionItems(colName);
              const theme = FOLDER_THEMES[index % FOLDER_THEMES.length];
              const uniqueTags = [
                ...new Set(items.flatMap((r) => r.tags || [])),
              ].slice(0, 2);

              return (
                <div
                  key={colName}
                  onClick={() => setActiveCollection(colName)}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-100 bg-white p-4 shadow-sm hover:shadow-lg hover:border-slate-300 transition-all cursor-pointer"
                >
                  <div className="flex items-start justify-between">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${theme.bg} text-white shadow-sm group-hover:scale-105 transition-transform`}>
                      <Folder className="h-5 w-5 fill-white/20" />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                        {items.length}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCollection(colName);
                        }}
                        className="opacity-0 group-hover:opacity-100 rounded-lg p-1 text-slate-300 hover:text-rose-500 transition-all"
                        title="Delete collection"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h4 className="text-xs font-extrabold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                      {colName}
                    </h4>
                    <div className="flex flex-wrap gap-1 mt-1.5 min-h-[18px]">
                      {uniqueTags.length > 0 ? (
                        uniqueTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-slate-50 border border-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500 truncate max-w-[80px]"
                          >
                            #{tag}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">No tags yet</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MODE 2: FOLDER DETAIL VIEW ──────────────────────── */}
      {activeCollection && (
        <div className="space-y-4 animate-fade-in">
          {/* Top Bar Back to Grid */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setActiveCollection(null)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all"
            >
              <ArrowLeft className="h-4 w-4 text-slate-500" />
              <span>All Workspaces</span>
            </button>
            <span className="text-xs font-bold text-slate-400">
              Showing {activeItems.length} items
            </span>
          </div>

          {/* Collection Detail Header Banner */}
          <div className="rounded-3xl border border-blue-100 bg-blue-50/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
                  <Folder className="h-6 w-6 fill-white/20" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">{activeCollection}</h3>
                  <p className="text-[10px] font-semibold text-slate-500">
                    Dedicated topic workspace & resource bucket
                  </p>
                </div>
              </div>
            </div>

            {/* Grid Metrics Panel inside Collection Detail */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="bg-white p-3 rounded-2xl shadow-xs border border-slate-100/50 flex flex-col justify-between">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total</span>
                <span className="text-base font-black text-slate-800 mt-1">{folderStats.total}</span>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-xs border border-slate-100/50 flex flex-col justify-between">
                <span className="text-[9px] font-bold text-blue-550 uppercase tracking-wider block">Studying</span>
                <span className="text-base font-black text-blue-700 mt-1">{folderStats.inProgress}</span>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-xs border border-slate-100/50 flex flex-col justify-between">
                <span className="text-[9px] font-bold text-emerald-550 uppercase tracking-wider block">Done</span>
                <span className="text-base font-black text-emerald-700 mt-1">{folderStats.completed}</span>
              </div>
            </div>

            {/* Inner Collection Search */}
            <div className="relative pt-1">
              <Search className="absolute left-3.5 top-4 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder={`Search inside ${activeCollection}...`}
                value={collectionQuery}
                onChange={(e) => setCollectionQuery(e.target.value)}
                className="h-10 w-full rounded-2xl border border-slate-200 bg-white pl-9 pr-3 text-xs font-semibold text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
              />
            </div>
          </div>

          {/* Item Feed */}
          {activeItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center space-y-2">
              <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
              <p className="text-xs font-bold text-slate-700">No resources in "{activeCollection}"</p>
              <p className="text-[10px] text-slate-400">
                Add matching tags or terms to your resources to group them here automatically.
              </p>
            </div>
          ) : (
            // Differentiated List Row Design (Differentiates Collections from Library list)
            <div className="space-y-2.5">
              {activeItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onViewDoc && onViewDoc(item)}
                  className="flex items-center justify-between p-3.5 bg-white border border-slate-100 rounded-2xl shadow-[0_2px_8px_rgba(148,163,184,0.04)] hover:border-blue-200 transition-all cursor-pointer hover:shadow-sm"
                >
                  <div className="flex items-center gap-3 overflow-hidden pr-2">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 border border-slate-100 shadow-xs">
                      <PlatformIcon category={item.uiCategory || item.category} className="h-5 w-5" />
                    </div>
                    <div className="overflow-hidden space-y-0.5">
                      <h4 className="text-xs font-bold text-slate-800 truncate leading-snug">{item.title}</h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">{item.uiCategory || item.category}</span>
                        {item.status && item.status !== 'Saved' && (
                          <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-bold ${
                            item.status === 'Completed' ? 'bg-emerald-50 text-emerald-700' :
                            item.status === 'In Progress' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {item.status}
                          </span>
                        )}
                        {item.status === 'In Progress' && typeof item.progressPercentage === 'number' && (
                          <span className="text-[9px] font-bold text-blue-500">({item.progressPercentage}%)</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewDoc && onViewDoc(item);
                      }}
                      className="flex h-8.5 px-3 items-center gap-1 bg-indigo-50 text-indigo-650 rounded-full hover:bg-indigo-100 font-bold text-[10px] transition-colors"
                      title="Study Workspace"
                    >
                      <BookOpen className="h-3 w-3" />
                      <span>Study</span>
                    </button>
                    {item.link && !item.link.startsWith('data:') && !item.link.startsWith('file:') && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-8.5 w-8.5 items-center justify-center bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition-colors"
                        title="Open Resource Link"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── CREATE COLLECTION MODAL ──────────────────────────── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4 border border-slate-100" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 text-blue-600">
              <FolderPlus className="h-5 w-5" />
              <h3 className="text-sm font-extrabold text-slate-900">Create Study Workspace</h3>
            </div>
            <p className="text-[11px] text-slate-400">
              Create a custom topic folder (e.g. "Compiler Design", "Placement Prep", "Operating Systems").
            </p>
            <form onSubmit={handleCreateCollection} className="space-y-4">
              <input
                type="text"
                autoFocus
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="e.g. Operating Systems"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10"
              />
              <div className="flex gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 active:scale-95 transition-all"
                >
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
