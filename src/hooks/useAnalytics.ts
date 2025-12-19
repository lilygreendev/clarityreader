import { useCallback, useEffect, useRef } from 'react';

// Privacy-safe analytics - no PII, no IP tracking, anonymous IDs only
const ANONYMOUS_ID_KEY = 'clarity-reader-anon-id';
const ANALYTICS_DATA_KEY = 'clarity-reader-analytics';

interface AnalyticsData {
  anonymousId: string;
  firstSeen: number;
  lastSeen: number;
  totalSessions: number;
  totalTimeMs: number;
  sessions: SessionData[];
}

interface SessionData {
  startTime: number;
  endTime?: number;
  durationMs?: number;
}

// Generate a random anonymous ID (no PII, not tied to user identity)
function generateAnonymousId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 16; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

function getOrCreateAnonymousId(): string {
  let id = localStorage.getItem(ANONYMOUS_ID_KEY);
  if (!id) {
    id = generateAnonymousId();
    localStorage.setItem(ANONYMOUS_ID_KEY, id);
  }
  return id;
}

function getAnalyticsData(): AnalyticsData {
  try {
    const stored = localStorage.getItem(ANALYTICS_DATA_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.warn('Failed to parse analytics data');
  }
  
  const anonymousId = getOrCreateAnonymousId();
  const now = Date.now();
  
  return {
    anonymousId,
    firstSeen: now,
    lastSeen: now,
    totalSessions: 0,
    totalTimeMs: 0,
    sessions: [],
  };
}

function saveAnalyticsData(data: AnalyticsData): void {
  try {
    // Keep only last 30 sessions to prevent localStorage bloat
    const trimmedData = {
      ...data,
      sessions: data.sessions.slice(-30),
    };
    localStorage.setItem(ANALYTICS_DATA_KEY, JSON.stringify(trimmedData));
  } catch (e) {
    console.warn('Failed to save analytics data');
  }
}

export interface AnalyticsSummary {
  anonymousId: string;
  totalSessions: number;
  totalTimeMinutes: number;
  averageSessionMinutes: number;
  firstSeenDate: Date;
  lastSeenDate: Date;
  recentSessions: { date: Date; durationMinutes: number }[];
  daysActive: number;
  weeklyActiveStatus: boolean;
}

export function useAnalytics() {
  const sessionStartRef = useRef<number | null>(null);
  const dataRef = useRef<AnalyticsData | null>(null);

  // Initialize and track session start
  useEffect(() => {
    const data = getAnalyticsData();
    dataRef.current = data;
    
    const now = Date.now();
    sessionStartRef.current = now;
    
    // Start new session
    data.lastSeen = now;
    data.totalSessions += 1;
    data.sessions.push({ startTime: now });
    
    saveAnalyticsData(data);
    
    console.log('[Analytics] Session started', { anonymousId: data.anonymousId });

    // Track session end on page unload
    const handleUnload = () => {
      if (sessionStartRef.current && dataRef.current) {
        const endTime = Date.now();
        const duration = endTime - sessionStartRef.current;
        
        dataRef.current.totalTimeMs += duration;
        
        // Update last session with end time
        const lastSession = dataRef.current.sessions[dataRef.current.sessions.length - 1];
        if (lastSession) {
          lastSession.endTime = endTime;
          lastSession.durationMs = duration;
        }
        
        saveAnalyticsData(dataRef.current);
      }
    };

    // Track visibility changes for accurate session timing
    const handleVisibilityChange = () => {
      if (document.hidden && sessionStartRef.current && dataRef.current) {
        // Page hidden - save current progress
        const now = Date.now();
        const duration = now - sessionStartRef.current;
        
        const lastSession = dataRef.current.sessions[dataRef.current.sessions.length - 1];
        if (lastSession && !lastSession.endTime) {
          lastSession.durationMs = duration;
        }
        
        saveAnalyticsData(dataRef.current);
      }
    };

    window.addEventListener('beforeunload', handleUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      handleUnload();
      window.removeEventListener('beforeunload', handleUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Track custom events (privacy-safe, no PII)
  const trackEvent = useCallback((eventName: string, properties?: Record<string, string | number | boolean>) => {
    console.log('[Analytics] Event:', eventName, properties);
    // Events are logged locally only - no external tracking
  }, []);

  // Get analytics summary
  const getSummary = useCallback((): AnalyticsSummary => {
    const data = dataRef.current || getAnalyticsData();
    
    // Calculate days active (unique days with sessions)
    const uniqueDays = new Set(
      data.sessions.map(s => new Date(s.startTime).toDateString())
    );
    
    // Check if active in last 7 days
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weeklyActiveStatus = data.sessions.some(s => s.startTime >= weekAgo);
    
    // Recent sessions with duration
    const recentSessions = data.sessions
      .filter(s => s.durationMs)
      .slice(-10)
      .map(s => ({
        date: new Date(s.startTime),
        durationMinutes: Math.round((s.durationMs || 0) / 60000),
      }));

    return {
      anonymousId: data.anonymousId,
      totalSessions: data.totalSessions,
      totalTimeMinutes: Math.round(data.totalTimeMs / 60000),
      averageSessionMinutes: data.totalSessions > 0 
        ? Math.round(data.totalTimeMs / data.totalSessions / 60000) 
        : 0,
      firstSeenDate: new Date(data.firstSeen),
      lastSeenDate: new Date(data.lastSeen),
      recentSessions,
      daysActive: uniqueDays.size,
      weeklyActiveStatus,
    };
  }, []);

  return {
    trackEvent,
    getSummary,
  };
}
