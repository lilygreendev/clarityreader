import { safeLocal } from '@/lib/safeStorage';
import { useState, useEffect, useCallback } from 'react';
import { Bookmark } from '@/types/reading';

const STORAGE_KEY = 'clearread-bookmarks';

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => {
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
    safeLocal.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
  }, [bookmarks]);

  const addBookmark = useCallback((chunkId: string, text: string) => {
    // Check if already bookmarked
    const exists = bookmarks.some(b => b.chunkId === chunkId);
    if (exists) {
      // Toggle off - remove bookmark
      setBookmarks(prev => prev.filter(b => b.chunkId !== chunkId));
      return;
    }
    
    const bookmark: Bookmark = {
      id: Math.random().toString(36).substring(2, 11),
      chunkId,
      text: text.slice(0, 100),
      createdAt: Date.now(),
    };
    setBookmarks(prev => [bookmark, ...prev]);
  }, [bookmarks]);

  const removeBookmark = useCallback((id: string) => {
    setBookmarks(prev => prev.filter(b => b.id !== id));
  }, []);

  const isBookmarked = useCallback((chunkId: string) => {
    return bookmarks.some(b => b.chunkId === chunkId);
  }, [bookmarks]);

  return {
    bookmarks,
    addBookmark,
    removeBookmark,
    isBookmarked,
  };
}
