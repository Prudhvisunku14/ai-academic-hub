import React, { useState } from 'react';
import { Folder, Plus, BookOpen, Layers, Check, Trash2 } from 'lucide-react';
import { DEFAULT_COLLECTIONS } from '../lib/constants';
import ResourceCard from './ResourceCard';

export default function CollectionsView({ resources, onEdit, onDelete, onViewDoc }) {
  const [collections, setCollections] = useState(() => {
    const saved = localStorage.getItem('academic_hub_collections');
    return saved ? JSON.parse(saved) : DEFAULT_COLLECTIONS;
  });

  const [activeCollection, setActiveCollection] = useState('All');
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
      if (activeCollection === name) setActiveCollection('All');
    }
  };

  const collectionResources = resources.filter((r) => {
    if (activeCollection === 'All') return true;
    const lowerCol = activeCollection.toLowerCase();
    const tagMatch = (r.tags || []).some((t) => t.toLowerCase().includes(lowerCol));
    const titleMatch = r.title?.toLowerCase().includes(lowerCol);
    const categoryMatch = r.category?.toLowerCase().includes(lowerCol);
    const descMatch = r.description?.toLowerCase().includes(lowerCol);
    return tagMatch || titleMatch || categoryMatch || descMatch;
  });

  return (
    <div className="space-y-4 px-4 pb-4">
      {/* Header */}
      <div className="flex items-center justify-between pt-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-600" />
            Study Collections
          </h2>
          <p className="text-[10px] text-slate-400">Organize your study resources by subjects & topics</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex h-9 items-center gap-1 px-3 rounded-full bg-blue-50 text-blue-600 text-xs font-bold hover:bg-blue-100 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Collection</span>
        </button>
      </div>

      {/* Horizontal Collections Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto py-1">
        <button
          onClick={() => setActiveCollection('All')}
          className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition-all ${
            activeCollection === 'All'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Folder className="h-3.5 w-3.5" />
          <span>All Resources ({resources.length})</span>
        </button>

        {collections.map((col) => {
          const isActive = activeCollection === col;
          const count = resources.filter((r) => {
            const lower = col.toLowerCase();
            return (
              r.title?.toLowerCase().includes(lower) ||
              r.category?.toLowerCase().includes(lower) ||
              (r.tags || []).some((t) => t.toLowerCase().includes(lower))
            );
          }).length;

          return (
            <div key={col} className="relative group shrink-0 flex items-center gap-1">
              <button
                onClick={() => setActiveCollection(col)}
                className={`flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Folder className="h-3.5 w-3.5" />
                <span>{col}</span>
                <span
                  className={`ml-1 rounded-full px-1.5 py-0.2 text-[9px] font-extrabold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
              {/* Delete collection button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteCollection(col);
                }}
                title={`Delete "${col}" collection`}
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] transition-all ${
                  isActive
                    ? 'bg-white/20 text-white hover:bg-red-500 hover:text-white'
                    : 'bg-slate-100 text-slate-400 hover:bg-red-100 hover:text-red-600'
                }`}
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Add Collection Form Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Create Study Collection</h3>
            <form onSubmit={handleCreateCollection} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="e.g. Operating Systems / Semester 6"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
              />
              <div className="flex gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
                >
                  Save Collection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collection Content Feed */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400 font-bold px-1">
          <span>Showing {collectionResources.length} items in "{activeCollection}"</span>
        </div>

        {collectionResources.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center space-y-2">
            <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-xs font-bold text-slate-700">No resources found in this collection</p>
            <p className="text-[10px] text-slate-400">Add relevant tags or titles matching "{activeCollection}" to auto-group them here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {collectionResources.map((resource) => (
              <ResourceCard
                key={resource.id}
                resource={resource}
                onEdit={onEdit}
                onDelete={onDelete}
                onViewDoc={onViewDoc}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
