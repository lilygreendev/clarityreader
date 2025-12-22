import { useState, useEffect, useCallback } from 'react';
import { ReadingSession, Bookmark, Annotation, SessionHighlight } from '@/types/reading';

const STORAGE_KEY = 'clearread-sessions';

export function useSessions() {
  const [sessions, setSessions] = useState<ReadingSession[]>(() => {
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

  const [currentSession, setCurrentSession] = useState<ReadingSession | null>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions]);

  const createSession = useCallback((
    name: string, 
    text: string, 
    annotations: Annotation[] = [], 
    highlights: SessionHighlight[] = []
  ): ReadingSession => {
    const session: ReadingSession = {
      id: Math.random().toString(36).substring(2, 11),
      name,
      text,
      bookmarks: [],
      annotations,
      highlights,
      progress: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setSessions(prev => [session, ...prev]);
    setCurrentSession(session);
    return session;
  }, []);

  const updateSession = useCallback((id: string, updates: Partial<ReadingSession>) => {
    setSessions(prev => prev.map(s => 
      s.id === id ? { ...s, ...updates, updatedAt: Date.now() } : s
    ));
    if (currentSession?.id === id) {
      setCurrentSession(prev => prev ? { ...prev, ...updates, updatedAt: Date.now() } : null);
    }
  }, [currentSession]);

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id));
    if (currentSession?.id === id) {
      setCurrentSession(null);
    }
  }, [currentSession]);

  const loadSession = useCallback((id: string) => {
    const session = sessions.find(s => s.id === id);
    if (session) {
      setCurrentSession(session);
    }
    return session;
  }, [sessions]);

  const addBookmark = useCallback((chunkId: string, text: string) => {
    if (!currentSession) return;
    
    const bookmark: Bookmark = {
      id: Math.random().toString(36).substring(2, 11),
      chunkId,
      text: text.slice(0, 100),
      createdAt: Date.now(),
    };
    
    const newBookmarks = [...currentSession.bookmarks, bookmark];
    updateSession(currentSession.id, { bookmarks: newBookmarks });
  }, [currentSession, updateSession]);

  const removeBookmark = useCallback((bookmarkId: string) => {
    if (!currentSession) return;
    
    const newBookmarks = currentSession.bookmarks.filter(b => b.id !== bookmarkId);
    updateSession(currentSession.id, { bookmarks: newBookmarks });
  }, [currentSession, updateSession]);

  const updateProgress = useCallback((progress: number) => {
    if (!currentSession) return;
    updateSession(currentSession.id, { progress: Math.min(100, Math.max(0, progress)) });
  }, [currentSession, updateSession]);

  return {
    sessions,
    currentSession,
    setCurrentSession,
    createSession,
    updateSession,
    deleteSession,
    loadSession,
    addBookmark,
    removeBookmark,
    updateProgress,
  };
}
