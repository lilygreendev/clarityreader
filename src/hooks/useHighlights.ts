import { safeLocal } from '@/lib/safeStorage';
import { useState, useEffect, useCallback } from 'react';
import { SessionHighlight } from '@/types/reading';

const STORAGE_KEY = 'clearread-highlights';

export type Highlight = SessionHighlight;

export function useHighlights() {
  const [highlights, setHighlights] = useState<Highlight[]>(() => {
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
    safeLocal.setItem(STORAGE_KEY, JSON.stringify(highlights));
  }, [highlights]);

  const setHighlightsFromSession = useCallback((sessionHighlights: Highlight[]) => {
    setHighlights(sessionHighlights);
  }, []);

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

  // Check if ALL words in the selection are already highlighted
  const areAllWordsHighlighted = useCallback((text: string) => {
    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    if (words.length === 0) return false;
    
    // Check if every word in the selection exists as a highlight
    return words.every(word => {
      const normalizedWord = word.toLowerCase().replace(/[^\w]/g, '');
      return highlights.some(h => {
        const highlightWords = h.text.toLowerCase().split(/\s+/);
        return highlightWords.some(hw => hw.replace(/[^\w]/g, '') === normalizedWord);
      });
    });
  }, [highlights]);

  const toggleHighlight = useCallback((text: string) => {
    // Only remove if ALL words are already highlighted
    if (areAllWordsHighlighted(text)) {
      removeHighlight(text);
      return false;
    } else {
      addHighlight(text);
      return true;
    }
  }, [areAllWordsHighlighted, removeHighlight, addHighlight]);

  return {
    highlights,
    setHighlightsFromSession,
    addHighlight,
    removeHighlight,
    isHighlighted,
    areAllWordsHighlighted,
    toggleHighlight,
  };
}
