import { useState, useEffect, useCallback } from 'react';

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
}

const getDefaultStats = (): ReadingStats => ({
  totalWordsRead: 0,
  totalTimeMinutes: 0,
  totalWordsAdded: 0,
  dailyStats: [],
  sessionStartTime: null,
});

const getTodayKey = () => new Date().toISOString().split('T')[0];

export function useReadingStats() {
  const [stats, setStats] = useState<ReadingStats>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  }, [stats]);

  const startSession = useCallback(() => {
    setStats(prev => ({
      ...prev,
      sessionStartTime: Date.now(),
    }));
  }, []);

  const endSession = useCallback(() => {
    setStats(prev => {
      if (!prev.sessionStartTime) return prev;
      
      const elapsedMinutes = Math.round((Date.now() - prev.sessionStartTime) / 60000);
      const today = getTodayKey();
      
      const existingDayIndex = prev.dailyStats.findIndex(d => d.date === today);
      let newDailyStats = [...prev.dailyStats];
      
      if (existingDayIndex >= 0) {
        newDailyStats[existingDayIndex] = {
          ...newDailyStats[existingDayIndex],
          timeSpentMinutes: newDailyStats[existingDayIndex].timeSpentMinutes + elapsedMinutes,
        };
      } else {
        newDailyStats.push({
          date: today,
          wordsRead: 0,
          timeSpentMinutes: elapsedMinutes,
          wordsAdded: 0,
        });
      }

      // Keep only last 30 days
      newDailyStats = newDailyStats.slice(-30);

      return {
        ...prev,
        totalTimeMinutes: prev.totalTimeMinutes + elapsedMinutes,
        dailyStats: newDailyStats,
        sessionStartTime: null,
      };
    });
  }, []);

  const recordWordsRead = useCallback((wordCount: number) => {
    setStats(prev => {
      const today = getTodayKey();
      const existingDayIndex = prev.dailyStats.findIndex(d => d.date === today);
      let newDailyStats = [...prev.dailyStats];
      
      if (existingDayIndex >= 0) {
        newDailyStats[existingDayIndex] = {
          ...newDailyStats[existingDayIndex],
          wordsRead: newDailyStats[existingDayIndex].wordsRead + wordCount,
        };
      } else {
        newDailyStats.push({
          date: today,
          wordsRead: wordCount,
          timeSpentMinutes: 0,
          wordsAdded: 0,
        });
      }

      newDailyStats = newDailyStats.slice(-30);

      return {
        ...prev,
        totalWordsRead: prev.totalWordsRead + wordCount,
        dailyStats: newDailyStats,
      };
    });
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
    startSession,
    endSession,
    recordWordsRead,
    recordWordAdded,
    resetStats,
  };
}

