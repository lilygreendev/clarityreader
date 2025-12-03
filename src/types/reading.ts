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
}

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
  { value: 'Lexend', label: 'Lexend (Default)' },
  { value: 'OpenDyslexic', label: 'OpenDyslexic' },
  { value: 'Atkinson Hyperlegible', label: 'Atkinson Hyperlegible' },
  { value: 'Comic Neue', label: 'Comic Neue' },
  { value: 'Verdana', label: 'Verdana' },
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
