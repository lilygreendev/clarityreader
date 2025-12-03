import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'clearread-highlights';

export interface Highlight {
  id: string;
  text: string;
  createdAt: number;
}

export function useHighlights() {
  const [highlights, setHighlights] = useState<Highlight[]>(() => {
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(highlights));
  }, [highlights]);

  const addHighlight = useCallback((text: string) => {
    const normalizedText = text.toLowerCase().trim();
    const exists = highlights.some(h => h.text.toLowerCase() === normalizedText);
    if (exists) return false;

    const newHighlight: Highlight = {
      id: Math.random().toString(36).substring(2, 11),
      text: text.trim(),
      createdAt: Date.now(),
    };
    setHighlights(prev => [newHighlight, ...prev]);
    return true;
  }, [highlights]);

  const removeHighlight = useCallback((text: string) => {
    const normalizedText = text.toLowerCase().trim();
    setHighlights(prev => prev.filter(h => h.text.toLowerCase() !== normalizedText));
  }, []);

  const isHighlighted = useCallback((text: string) => {
    const normalizedText = text.toLowerCase().trim();
    return highlights.some(h => h.text.toLowerCase() === normalizedText);
  }, [highlights]);

  const toggleHighlight = useCallback((text: string) => {
    if (isHighlighted(text)) {
      removeHighlight(text);
      return false;
    } else {
      addHighlight(text);
      return true;
    }
  }, [isHighlighted, removeHighlight, addHighlight]);

  return {
    highlights,
    addHighlight,
    removeHighlight,
    isHighlighted,
    toggleHighlight,
  };
}
