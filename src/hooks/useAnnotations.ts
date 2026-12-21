import { safeLocal } from '@/lib/safeStorage';
import { useState, useEffect, useCallback } from 'react';
import { Annotation } from '@/types/reading';

const STORAGE_KEY = 'clearread-annotations';

export function useAnnotations() {
  const [annotations, setAnnotations] = useState<Annotation[]>(() => {
    if (typeof window !== 'undefined') {
      const stored = safeLocal.getItem(STORAGE_KEY);
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {
          return [];
        }
      }
    }
    return [];
  });

  useEffect(() => {
    safeLocal.setItem(STORAGE_KEY, JSON.stringify(annotations));
  }, [annotations]);

  const setAnnotationsFromSession = useCallback((sessionAnnotations: Annotation[]) => {
    setAnnotations(sessionAnnotations);
  }, []);

  const addAnnotation = useCallback((chunkId: string, note: string, highlightedText: string) => {
    const annotation: Annotation = {
      id: Math.random().toString(36).substring(2, 11),
      chunkId,
      note,
      highlightedText,
      createdAt: Date.now(),
    };
    setAnnotations(prev => [annotation, ...prev]);
    return annotation;
  }, []);

  const removeAnnotation = useCallback((id: string) => {
    setAnnotations(prev => prev.filter(a => a.id !== id));
  }, []);

  const getAnnotationsForChunk = useCallback((chunkId: string) => {
    return annotations.filter(a => a.chunkId === chunkId);
  }, [annotations]);

  return {
    annotations,
    setAnnotationsFromSession,
    addAnnotation,
    removeAnnotation,
    getAnnotationsForChunk,
  };
}
