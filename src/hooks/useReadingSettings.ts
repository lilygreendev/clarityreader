import { useState, useEffect, useCallback } from 'react';
import { ReadingSettings } from '@/types/reading';

const DEFAULT_SETTINGS: ReadingSettings = {
  fontSize: 18,
  letterSpacing: 0.05,
  lineHeight: 2.0,
  wordSpacing: 0.15,
  theme: 'light',
  isSimplified: false,
};

const STORAGE_KEY = 'clearread-settings';

export function useReadingSettings() {
  const [settings, setSettings] = useState<ReadingSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
        } catch {
          return DEFAULT_SETTINGS;
        }
      }
    }
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    // Apply theme class to document
    const root = document.documentElement;
    root.classList.remove('theme-warm', 'theme-light', 'theme-dark', 'theme-high-contrast');
    if (settings.theme !== 'light') {
      root.classList.add(`theme-${settings.theme}`);
    }
    
    // Apply CSS variables
    root.style.setProperty('--letter-spacing', `${settings.letterSpacing}em`);
    root.style.setProperty('--line-height', `${settings.lineHeight}`);
  }, [settings.theme, settings.letterSpacing, settings.lineHeight]);

  const updateSetting = useCallback(<K extends keyof ReadingSettings>(
    key: K,
    value: ReadingSettings[K]
  ) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return {
    settings,
    updateSetting,
    resetSettings,
  };
}
