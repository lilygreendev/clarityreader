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
  theme: 'warm' | 'light' | 'dark' | 'high-contrast';
  isSimplified: boolean;
}

export interface SelectionPopupData {
  text: string;
  x: number;
  y: number;
  translation?: string;
  definition?: string;
  simplified?: string;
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
