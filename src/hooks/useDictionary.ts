import { safeLocal } from '@/lib/safeStorage';
import { useState, useEffect, useCallback } from 'react';
import { SavedWord } from '@/types/reading';

const STORAGE_KEY = 'clearread-dictionary';

export function useDictionary() {
  const [savedWords, setSavedWords] = useState<SavedWord[]>(() => {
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
    safeLocal.setItem(STORAGE_KEY, JSON.stringify(savedWords));
  }, [savedWords]);

  const addWord = useCallback((word: string, definition: string) => {
    const exists = savedWords.some(w => w.word.toLowerCase() === word.toLowerCase());
    if (exists) return;

    const newWord: SavedWord = {
      id: Math.random().toString(36).substring(2, 11),
      word,
      definition,
      createdAt: Date.now(),
    };
    setSavedWords(prev => [newWord, ...prev]);
  }, [savedWords]);

  const removeWord = useCallback((id: string) => {
    setSavedWords(prev => prev.filter(w => w.id !== id));
  }, []);

  return {
    savedWords,
    addWord,
    removeWord,
  };
}
