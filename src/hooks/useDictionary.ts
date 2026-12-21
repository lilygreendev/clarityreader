import { useState, useEffect, useCallback } from 'react';
import { SavedWord } from '@/types/reading';
import { findSavedWord } from '@/lib/definition';

const STORAGE_KEY = 'clearread-dictionary';

export function useDictionary() {
  const [savedWords, setSavedWords] = useState<SavedWord[]>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedWords));
  }, [savedWords]);

  /** Saves a word once. Returns false when it is already saved or empty, so callers can say so. */
  const addWord = useCallback((word: string, definition: string, source?: SavedWord['source']): boolean => {
    if (!word.trim() || findSavedWord(savedWords, word)) return false;

    const newWord: SavedWord = {
      id: Math.random().toString(36).substring(2, 11),
      word: word.trim(),
      definition,
      ...(source ? { source } : {}),
      createdAt: Date.now(),
    };
    setSavedWords(prev => [newWord, ...prev]);
    return true;
  }, [savedWords]);

  const removeWord = useCallback((id: string) => {
    setSavedWords(prev => prev.filter(w => w.id !== id));
  }, []);

  /** Puts a just-removed entry back where it was. */
  const restoreWord = useCallback((entry: SavedWord, index = 0) => {
    setSavedWords(prev => prev.some(w => w.id === entry.id) ? prev : [...prev.slice(0, index), entry, ...prev.slice(index)]);
  }, []);

  return {
    restoreWord,
    savedWords,
    addWord,
    removeWord,
  };
}
