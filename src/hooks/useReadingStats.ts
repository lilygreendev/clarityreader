import { safeLocal } from '@/lib/safeStorage';
import { localDay, newEncounteredWords } from "@/lib/readingMetrics";
import { useState, useEffect, useCallback, useRef } from 'react';

const STORAGE_KEY = 'clearread-reading-stats';

export interface DailyStats {
  date: string;
  wordsRead: number;
  timeSpentMinutes: number;
  wordsAdded: number;
}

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

const getTodayKey = localDay;

export function useReadingStats() {
  const [stats, setStats] = useState<ReadingStats>(() => {
    if (typeof window !== 'undefined') {
      const stored = safeLocal.getItem(STORAGE_KEY);
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {
          return getDefaultStats();
        }
      }
    }
    return getDefaultStats();
  });

  useEffect(() => {
    safeLocal.setItem(STORAGE_KEY, JSON.stringify(stats));
  }, [stats]);

  const recordEncountered = useCallback((documentKey: string, extent: number) => {
    setStats(prev => {
      const day = localDay();
      const key = `${day}:${documentKey}`;
      const delta = newEncounteredWords(prev.encounteredDocuments?.[key] || 0, extent);
      if (!delta) return prev;
      return { ...prev, encounteredWords: (prev.encounteredWords || 0) + delta,
        encounteredDaily: { ...prev.encounteredDaily, [day]: (prev.encounteredDaily?.[day] || 0) + delta },
        encounteredDocuments: { ...prev.encounteredDocuments, [key]: extent } };
    });
  }, []);

  // Persist seconds while the document is visible and the user is active.
  const lastInput = useRef(Date.now());
  useEffect(() => {
    const touch = () => { lastInput.current = Date.now(); };
    for (const event of ['pointerdown', 'keydown', 'scroll']) window.addEventListener(event, touch, true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && document.querySelector('.reading-chunk') && (Date.now() - lastInput.current < 60000 || document.querySelector(".tts-active"))) {
        setStats(prev => ({ ...prev, activeSeconds: (prev.activeSeconds || 0) + 1 }));
      }
    }, 1000);
    return () => {
      clearInterval(timer);
      for (const event of ['pointerdown', 'keydown', 'scroll']) window.removeEventListener(event, touch, true);
    };
  }, []);

  const recordWordAdded = useCallback(() => {
    setStats(prev => {
      const today = getTodayKey();
      const existingDayIndex = prev.dailyStats.findIndex(d => d.date === today);
      let newDailyStats = [...prev.dailyStats];
      
      if (existingDayIndex >= 0) {
        newDailyStats[existingDayIndex] = {
          ...newDailyStats[existingDayIndex],
          wordsAdded: newDailyStats[existingDayIndex].wordsAdded + 1,
        };
      } else {
        newDailyStats.push({
          date: today,
          wordsRead: 0,
          timeSpentMinutes: 0,
          wordsAdded: 1,
        });
      }

      newDailyStats = newDailyStats.slice(-30);

      return {
        ...prev,
        totalWordsAdded: prev.totalWordsAdded + 1,
        dailyStats: newDailyStats,
      };
    });
  }, []);

  const resetStats = useCallback(() => {
    setStats(getDefaultStats());
  }, []);

  return {
    stats,
    recordEncountered,
    recordWordAdded,
    resetStats,
  };
}

