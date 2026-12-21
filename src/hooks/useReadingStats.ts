import { localDay, creditedDelta } from "@/lib/readingMetrics";
import { useState, useEffect, useCallback, useRef } from 'react';

const STORAGE_KEY = 'clearread-reading-stats';

/** One calendar day of the earlier counters. wordsAdded is still written; the other two stopped changing. */
export interface DailyStats {
  date: string;
  wordsRead: number;
  timeSpentMinutes: number;
  wordsAdded: number;
}

/**
 * Stored shape, unchanged. What each field holds:
 * - totalWordsRead / dailyStats[].wordsRead: earlier method, the full length of every text opened. No longer written.
 * - totalTimeMinutes / dailyStats[].timeSpentMinutes: earlier method, whole minutes per closed reading. No longer written.
 * - totalWordsAdded / dailyStats[].wordsAdded: one per word saved; removing a word does not lower it.
 * - encounteredWords / encounteredDaily[day]: estimated words read, first pass per text per day.
 * - encounteredDocuments["day:text"]: words already counted for that text on that day.
 * - activeSeconds: seconds with the reader showing and the person active. All time only; no per-day record exists.
 */
export interface ReadingStats {
  totalWordsRead: number;
  totalTimeMinutes: number;
  totalWordsAdded: number;
  dailyStats: DailyStats[];
  sessionStartTime: number | null;
  encounteredWords?: number;
  encounteredDaily?: Record<string, number>;
  encounteredDocuments?: Record<string, number>;
  activeSeconds?: number;
}

const getDefaultStats = (): ReadingStats => ({
  totalWordsRead: 0,
  totalTimeMinutes: 0,
  totalWordsAdded: 0,
  dailyStats: [],
  sessionStartTime: null,
});

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** Old or partly written records load as they are; only the fields the panel cannot do without are filled in. */
export function normalizeStats(raw: unknown): ReadingStats {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return getDefaultStats();
  const stored = raw as Partial<ReadingStats>;
  return {
    ...getDefaultStats(),
    ...stored,
    totalWordsRead: num(stored.totalWordsRead),
    totalTimeMinutes: num(stored.totalTimeMinutes),
    totalWordsAdded: num(stored.totalWordsAdded),
    dailyStats: Array.isArray(stored.dailyStats) ? stored.dailyStats.filter(d => d && typeof d.date === 'string') : [],
  };
}

// Time and words count only while the reader is showing, the tab is in front, and the person
// did something in the last minute or narration is speaking. A paused narration stops both until it is
// resumed or stopped. Only the person's own input counts: the app moves the scroll position itself.
let lastInputAt = Date.now();
export const isReaderActive = () =>
  document.visibilityState === 'visible' &&
  !document.querySelector('[data-narration-paused="true"]') &&
  !!(document.querySelector('[data-paragraph-id] .reading-chunk') as HTMLElement | null)?.offsetParent &&
  (Date.now() - lastInputAt < 60000 || !!document.querySelector('[data-narrating="true"]'));

export function useReadingStats() {
  const [stats, setStats] = useState<ReadingStats>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          return normalizeStats(JSON.parse(stored));
        } catch {
          return getDefaultStats();
        }
      }
    }
    return getDefaultStats();
  });
  const latest = useRef(stats);
  latest.current = stats;

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); } catch { /* a full store must not break reading */ }
  }, [stats]);

  /** Words already counted for this text today. */
  const creditedToday = useCallback(
    (documentKey: string) => latest.current.encounteredDocuments?.[`${localDay()}:${documentKey}`] || 0,
    [],
  );

  /** Count one paragraph that stayed on screen long enough. Never more than the text's own length per day. */
  const recordRead = useCallback((documentKey: string, paragraphWords: number, documentWords: number) => {
    setStats(prev => {
      const day = localDay();
      const key = `${day}:${documentKey}`;
      const soFar = prev.encounteredDocuments?.[key] || 0;
      const delta = creditedDelta(soFar, paragraphWords, documentWords);
      if (!delta) return prev;
      return { ...prev, encounteredWords: (prev.encounteredWords || 0) + delta,
        encounteredDaily: { ...prev.encounteredDaily, [day]: (prev.encounteredDaily?.[day] || 0) + delta },
        encounteredDocuments: { ...prev.encounteredDocuments, [key]: soFar + delta } };
    });
  }, []);

  useEffect(() => {
    const touch = () => { lastInputAt = Date.now(); };
    for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(event, touch, true);
    const timer = window.setInterval(() => {
      if (isReaderActive()) setStats(prev => ({ ...prev, activeSeconds: (prev.activeSeconds || 0) + 1 }));
    }, 1000);
    return () => {
      clearInterval(timer);
      for (const event of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.removeEventListener(event, touch, true);
    };
  }, []);

  const recordWordAdded = useCallback(() => {
    setStats(prev => {
      const today = localDay();
      const existingDayIndex = prev.dailyStats.findIndex(d => d.date === today);
      let newDailyStats = [...prev.dailyStats];

      if (existingDayIndex >= 0) {
        newDailyStats[existingDayIndex] = {
          ...newDailyStats[existingDayIndex],
          wordsAdded: (newDailyStats[existingDayIndex].wordsAdded || 0) + 1,
        };
      } else {
        newDailyStats.push({ date: today, wordsRead: 0, timeSpentMinutes: 0, wordsAdded: 1 });
      }

      newDailyStats = newDailyStats.slice(-30);

      return { ...prev, totalWordsAdded: prev.totalWordsAdded + 1, dailyStats: newDailyStats };
    });
  }, []);

  const resetStats = useCallback(() => {
    setStats(getDefaultStats());
  }, []);

  return { stats, recordRead, creditedToday, recordWordAdded, resetStats };
}
