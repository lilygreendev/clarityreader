import { safeLocal } from '@/lib/safeStorage';
import { reconcileCreatedSession } from "@/lib/sessionReconcile";
import { useState, useEffect, useCallback, useRef } from 'react';
import { ReadingSession, Bookmark, Annotation, SessionHighlight } from '@/types/reading';
import { supabase } from '@/integrations/supabase/client';
import type { User } from '@supabase/supabase-js';

const STORAGE_KEY = 'clearread-sessions';

function getLocalSessions(): ReadingSession[] {
  if (typeof window === 'undefined') return [];
  const stored = safeLocal.getItem(STORAGE_KEY);
  if (stored) {
    try { return JSON.parse(stored); } catch { return []; }
  }
  return [];
}

function saveLocalSessions(sessions: ReadingSession[]) {
  safeLocal.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

// Convert DB row to ReadingSession
function dbRowToSession(row: any): ReadingSession {
  return {
    id: row.id,
    name: row.name,
    text: row.text,
    bookmarks: (row.bookmarks || []) as Bookmark[],
    annotations: (row.annotations || []) as Annotation[],
    highlights: (row.highlights || []) as SessionHighlight[],
    progress: row.progress || 0,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

export function useSessions() {
  const [sessions, setSessions] = useState<ReadingSession[]>(getLocalSessions);
  const [currentSession, setCurrentSession] = useState<ReadingSession | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const pendingCreates = useRef(new Map<string, Partial<ReadingSession>>());
  const resolvedIds = useRef(new Map<string, string>());

  // Track auth state
  useEffect(() => {
    let cancelled = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) setUser(session?.user ?? null);
    });
    // Defer initial session fetch to avoid setState during render
    const timer = setTimeout(() => {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!cancelled) setUser(session?.user ?? null);
      });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  // Save to localStorage always (offline fallback)
  useEffect(() => {
    saveLocalSessions(sessions);
  }, [sessions]);

  // Fetch sessions from cloud when user logs in
  useEffect(() => {
    if (!user) return;

    const fetchCloudSessions = async () => {
      setSyncing(true);
      try {
        const { data, error } = await supabase
          .from('reading_sessions')
          .select('*')
          .order('updated_at', { ascending: false });

        if (error) {
          console.error('Failed to fetch cloud sessions:', error);
          return;
        }

        const cloudSessions = (data || []).map(dbRowToSession);
        
        // Merge: cloud sessions take priority, but keep local-only sessions
        const localSessions = getLocalSessions();
        const cloudIds = new Set(cloudSessions.map(s => s.id));
        const localOnly = localSessions.filter(s => !cloudIds.has(s.id));
        
        // Upload local-only sessions to cloud
        for (const local of localOnly) {
          try {
            const { data: inserted, error: insertErr } = await supabase
              .from('reading_sessions')
              .insert({
                user_id: user.id,
                name: local.name,
                text: local.text,
                bookmarks: local.bookmarks as any,
                annotations: local.annotations as any,
                highlights: local.highlights as any,
                progress: local.progress,
              })
              .select()
              .single();

            if (!insertErr && inserted) {
              // Update the local session with the cloud ID
              const cloudSession = dbRowToSession(inserted);
              cloudSessions.push(cloudSession);
            }
          } catch (e) {
            console.warn('Failed to upload local session:', e);
          }
        }

        setSessions(cloudSessions);
      } catch (e) {
        console.error('Cloud sync error:', e);
      } finally {
        setSyncing(false);
      }
    };

    fetchCloudSessions();
  }, [user]);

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

    // Save to cloud if authenticated
    if (user) {
      pendingCreates.current.set(session.id, {});
      supabase
        .from('reading_sessions')
        .insert({
          user_id: user.id,
          name,
          text,
          annotations: annotations as any,
          highlights: highlights as any,
          bookmarks: [] as any,
          progress: 0,
        })
        .select()
        .single()
        .then(({ data, error }) => {
          if (!error && data) {
            const edits = pendingCreates.current.get(session.id) || {};
            const cloudSession = reconcileCreatedSession(dbRowToSession(data), edits);
            resolvedIds.current.set(session.id, data.id);
            pendingCreates.current.delete(session.id);
            setSessions(prev => prev.map(s => s.id === session.id ? cloudSession : s));
            setCurrentSession(prev => prev?.id === session.id ? cloudSession : prev);
            if (Object.keys(edits).length) {
              const { name, text, annotations, highlights, bookmarks, progress } = edits;
              const updates = Object.fromEntries(Object.entries({ name, text, annotations, highlights, bookmarks, progress }).filter(([, v]) => v !== undefined));
              supabase.from('reading_sessions').update(updates as never).eq('id', data.id).then(({ error }) => {
                if (error) console.warn('Could not sync pending changes');
              });
            }
          } else { pendingCreates.current.delete(session.id); }
        });
    }

    setSessions(prev => [session, ...prev]);
    setCurrentSession(session);
    return session;
  }, [user, currentSession]);

  const updateSession = useCallback((id: string, updates: Partial<ReadingSession>) => {
    const originalId = id;
    id = resolvedIds.current.get(id) || id;
    if (pendingCreates.current.has(originalId)) pendingCreates.current.set(originalId, { ...pendingCreates.current.get(originalId), ...updates });
    setSessions(prev => prev.map(s =>
      s.id === id ? { ...s, ...updates, updatedAt: Date.now() } : s
    ));
    setCurrentSession(prev => prev?.id === id ? { ...prev, ...updates, updatedAt: Date.now() } : prev);

    // Sync to cloud
    if (user && !pendingCreates.current.has(originalId) && /^[0-9a-f-]{36}$/i.test(id)) {
      const dbUpdates: Record<string, any> = {};
      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.text !== undefined) dbUpdates.text = updates.text;
      if (updates.bookmarks !== undefined) dbUpdates.bookmarks = updates.bookmarks;
      if (updates.annotations !== undefined) dbUpdates.annotations = updates.annotations;
      if (updates.highlights !== undefined) dbUpdates.highlights = updates.highlights;
      if (updates.progress !== undefined) dbUpdates.progress = updates.progress;

      if (Object.keys(dbUpdates).length > 0) {
        supabase.from('reading_sessions').update(dbUpdates as never).eq('id', id).then(({ error }) => {
          if (error) console.warn('Failed to sync session update:', error);
        });
      }
    }
  }, [currentSession, user]);

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id));
    if (currentSession?.id === id) {
      setCurrentSession(null);
    }

    if (user) {
      supabase.from('reading_sessions').delete().eq('id', id).then(({ error }) => {
        if (error) console.warn('Failed to delete cloud session:', error);
      });
    }
  }, [currentSession, user]);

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
    syncing,
    isCloudEnabled: !!user,
  };
}
