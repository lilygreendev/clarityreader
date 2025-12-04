export interface TextChunk {
  id: string;
  content: string;
  isComplex: boolean;
  simplifiedContent?: string;
  keywords: string[];
}

export interface ReadingSettings {
  fontSize: number;
  letterSpacing: number;
  lineHeight: number;
  wordSpacing: number;
  theme: 'light' | 'dark' | 'high-contrast';
  isSimplified: boolean;
  highlightKeywords: boolean;
  fontFamily: string;
  voiceId: string;
  focusMode: boolean;
  lastTranslateLang: string;
  highlightColor: string;
  bionicReading: boolean;
  showComplexIndicators: boolean;
  columnWidth: number; // 50-100 percentage
  readingMode: 'default' | 'dyslexia' | 'adhd' | 'low-vision' | 'esl';
  eslOutputMode: boolean; // Simplified AI outputs for ESL users
}

export type ReadingModePreset = {
  id: 'default' | 'dyslexia' | 'adhd' | 'low-vision' | 'esl';
  name: string;
  description: string;
  settings: Partial<ReadingSettings>;
};

export const READING_MODE_PRESETS: ReadingModePreset[] = [
  {
    id: 'default',
    name: 'Default',
    description: 'Standard reading experience',
    settings: {
      fontFamily: 'Verdana',
      fontSize: 18,
      lineHeight: 2.0,
      letterSpacing: 0.05,
      bionicReading: false,
      focusMode: false,
      eslOutputMode: false,
    },
  },
  {
    id: 'esl',
    name: 'ESL Mode',
    description: 'Simplified AI outputs, clear language',
    settings: {
      fontFamily: 'Lexend',
      fontSize: 19,
      lineHeight: 2.2,
      letterSpacing: 0.06,
      bionicReading: false,
      focusMode: false,
      eslOutputMode: true,
    },
  },
  {
    id: 'dyslexia',
    name: 'Dyslexia Mode',
    description: 'OpenDyslexic font, wider spacing',
    settings: {
      fontFamily: 'OpenDyslexic',
      fontSize: 20,
      lineHeight: 2.4,
      letterSpacing: 0.12,
      bionicReading: false,
      focusMode: false,
    },
  },
  {
    id: 'adhd',
    name: 'ADHD Mode',
    description: 'Bionic reading, focus mode, calm layout',
    settings: {
      fontFamily: 'Lexend',
      fontSize: 19,
      lineHeight: 2.2,
      letterSpacing: 0.08,
      bionicReading: true,
      focusMode: true,
    },
  },
  {
    id: 'low-vision',
    name: 'Low Vision Mode',
    description: 'Large text, high contrast',
    settings: {
      fontFamily: 'Atkinson Hyperlegible',
      fontSize: 26,
      lineHeight: 2.6,
      letterSpacing: 0.1,
      bionicReading: false,
      focusMode: false,
      theme: 'high-contrast',
    },
  },
];

export interface Annotation {
  id: string;
  chunkId: string;
  note: string;
  highlightedText: string;
  createdAt: number;
}

export interface SavedWord {
  id: string;
  word: string;
  definition: string;
  createdAt: number;
}

export const FONT_OPTIONS = [
  { value: 'Verdana', label: 'Verdana (Default)' },
  { value: 'Lexend', label: 'Lexend' },
  { value: 'OpenDyslexic', label: 'OpenDyslexic' },
  { value: 'Atkinson Hyperlegible', label: 'Atkinson Hyperlegible' },
  { value: 'Georgia', label: 'Georgia' },
];

export const VOICE_OPTIONS = [
  { id: 'default', name: 'Default Voice' },
  { id: 'Google UK English Female', name: 'UK Female' },
  { id: 'Google UK English Male', name: 'UK Male' },
  { id: 'Google US English', name: 'US English' },
  { id: 'Microsoft Zira', name: 'Zira (Clear)' },
  { id: 'Microsoft David', name: 'David (Calm)' },
];

export interface SelectionPopupData {
  text: string;
  x: number;
  y: number;
}

export interface Bookmark {
  id: string;
  chunkId: string;
  text: string;
  createdAt: number;
}

export interface ReadingSession {
  id: string;
  name: string;
  text: string;
  bookmarks: Bookmark[];
  progress: number;
  createdAt: number;
  updatedAt: number;
}

export type Language = {
  code: string;
  name: string;
};

export const SUPPORTED_LANGUAGES: Language[] = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ru', name: 'Russian' },
];
