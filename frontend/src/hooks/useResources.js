import { useCallback, useEffect, useMemo, useState } from 'react';
import { resourceApi } from '../lib/api';

const normalizeTags = (tags) =>
  Array.isArray(tags)
    ? tags.map((tag) => String(tag).trim()).filter(Boolean)
    : String(tags || '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);

export function useResources() {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadResources = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await resourceApi.getAll();
      setResources(response.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load resources');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const createResource = useCallback(async (payload) => {
    setSaving(true);
    setError('');
    try {
      const response = await resourceApi.create({ ...payload, tags: normalizeTags(payload.tags) });
      setResources((current) => [response.data, ...current]);
      return response.data;
    } catch (err) {
      setError(err.message || 'Failed to create resource');
      throw err;
    } finally {
      setSaving(false);
    }
  }, []);

  const updateResource = useCallback(async (id, payload) => {
    setSaving(true);
    setError('');
    try {
      const response = await resourceApi.update(id, { ...payload, tags: normalizeTags(payload.tags) });
      setResources((current) => current.map((item) => (item.id === id ? response.data : item)));
      return response.data;
    } catch (err) {
      setError(err.message || 'Failed to update resource');
      throw err;
    } finally {
      setSaving(false);
    }
  }, []);

  const updateStatus = useCallback(async (id, status, progressPercentage) => {
    setError('');
    try {
      const response = await resourceApi.updateStatus(id, status, progressPercentage);
      setResources((current) => current.map((item) => (item.id === id ? response.data : item)));
      return response.data;
    } catch (err) {
      setError(err.message || 'Failed to update resource status');
      throw err;
    }
  }, []);

  const analyzeResource = useCallback(async (id) => {
    setError('');
    try {
      const response = await resourceApi.analyze(id);
      const updatedResource = response.data?.resource || response.data;
      if (updatedResource) {
        setResources((current) => current.map((item) => (item.id === id ? updatedResource : item)));
      }
      return response.data;
    } catch (err) {
      setError(err.message || 'Failed to analyze resource');
      throw err;
    }
  }, []);

  const deleteResource = useCallback(async (id) => {
    setSaving(true);
    setError('');
    try {
      await resourceApi.delete(id);
      setResources((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message || 'Failed to delete resource');
      throw err;
    } finally {
      setSaving(false);
    }
  }, []);

  return useMemo(
    () => ({
      resources,
      loading,
      saving,
      error,
      loadResources,
      createResource,
      updateResource,
      deleteResource,
      updateStatus,
      analyzeResource,
    }),
    [resources, loading, saving, error, loadResources, createResource, updateResource, deleteResource, updateStatus, analyzeResource],
  );
}
