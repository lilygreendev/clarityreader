import { useState, useEffect, useCallback, useRef } from 'react';
import { applyPreset as withPreset, pushHistory, PresetId } from '@/lib/presets';
import { ReadingSettings } from '@/types/reading';

export const DEFAULT_SETTINGS: ReadingSettings = {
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
    const root = document.documentElement;
    root.classList.remove('theme-warm', 'theme-light', 'theme-dark', 'theme-high-contrast');
    if (settings.theme !== 'light') {
      root.classList.add(`theme-${settings.theme}`);
    }
    
    // Set font family via data attribute for CSS to pick up
    document.body.setAttribute('data-font', settings.fontFamily);
    
    // Set highlight color via data attribute
    document.body.setAttribute('data-highlight', settings.highlightColor);
    
    root.style.setProperty('--letter-spacing', `${settings.letterSpacing}em`);
    root.style.setProperty('--line-height', `${settings.lineHeight}`);
  }, [settings.theme, settings.letterSpacing, settings.lineHeight, settings.fontFamily, settings.highlightColor]);

  // Undo: a snapshot is kept before each change. Quick repeats of one control (a slider drag)
  // and the several values a preset sets together count as one step.
  const current = useRef(settings);
  current.current = settings;
  const history = useRef<ReadingSettings[]>([]);
  const lastChange = useRef<{ key: string; time: number }>({ key: '', time: 0 });
  const [canUndo, setCanUndo] = useState(false);

  const remember = useCallback((key: string) => {
    const now = Date.now();
    const sameStep = now - lastChange.current.time < 1000 && (lastChange.current.key === key || now - lastChange.current.time < 30);
    lastChange.current = { key, time: now };
    if (sameStep) return;
    history.current = pushHistory(history.current, current.current);
    setCanUndo(true);
  }, []);

  const updateSetting = useCallback(<K extends keyof ReadingSettings>(
    key: K,
    value: ReadingSettings[K]
  ) => {
    if (current.current[key] === value) return;
    // The translation language is chosen in the reader toolbar, not in Settings, so it is not an undo step.
    if (key !== 'lastTranslateLang') remember(key);
    setSettings(prev => ({ ...prev, [key]: value }));
  }, [remember]);

  const applyPreset = useCallback((id: PresetId) => {
    remember(`preset:${id}:${Date.now()}`);
    setSettings(prev => withPreset(prev, id));
  }, [remember]);

  const resetSettings = useCallback(() => {
    remember(`reset:${Date.now()}`);
    setSettings(prev => ({ ...DEFAULT_SETTINGS, lastTranslateLang: prev.lastTranslateLang }));
  }, [remember]);

  const undoSettings = useCallback(() => {
    const previous = history.current[history.current.length - 1];
    if (!previous) return;
    history.current = history.current.slice(0, -1);
    lastChange.current = { key: '', time: 0 };
    setCanUndo(history.current.length > 0);
    setSettings(prev => ({ ...previous, lastTranslateLang: prev.lastTranslateLang }));
  }, []);

  return {
    settings,
    updateSetting,
    applyPreset,
    resetSettings,
    undoSettings,
    canUndo,
  };
}
