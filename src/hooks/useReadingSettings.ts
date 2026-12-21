import { safeLocal } from '@/lib/safeStorage';
import { useState, useEffect, useCallback } from 'react';
import { ReadingSettings } from '@/types/reading';

const DEFAULT_SETTINGS: ReadingSettings = {
  fontSize: 18,
  letterSpacing: 0.05,
  lineHeight: 2.0,
  wordSpacing: 0.15,
  theme: 'light',
  isSimplified: false,
  highlightKeywords: false,
  fontFamily: 'Verdana',
  voiceId: 'default',
  focusMode: false,
  lastTranslateLang: 'es',
  highlightColor: 'orange',
  bionicReading: false,
  showComplexIndicators: false,
  columnWidth: 75,
  readingMode: 'default',
};

const STORAGE_KEY = 'clearread-settings';

export function useReadingSettings() {
  const [settings, setSettings] = useState<ReadingSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = safeLocal.getItem(STORAGE_KEY);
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
    safeLocal.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('theme-warm', 'theme-light', 'theme-dark', 'theme-high-contrast');
    if (settings.theme !== 'light') {
      root.classList.add(`theme-${settings.theme}`);
    }
    // Lets the "dark:" colour variants follow the app's own dark and high-contrast themes.
    root.classList.toggle('dark', settings.theme === 'dark' || settings.theme === 'high-contrast');
    
    // Set font family via data attribute for CSS to pick up
    document.body.setAttribute('data-font', settings.fontFamily);
    
    // Set highlight color via data attribute
    document.body.setAttribute('data-highlight', settings.highlightColor);
    
    root.style.setProperty('--letter-spacing', `${settings.letterSpacing}em`);
    root.style.setProperty('--line-height', `${settings.lineHeight}`);
  }, [settings.theme, settings.letterSpacing, settings.lineHeight, settings.fontFamily, settings.highlightColor]);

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
