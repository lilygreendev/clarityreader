import { Button } from '@/components/ui/button';
import {
  Play,
  Pause,
  Minus,
  Plus,
  Sun,
  Moon,
  FastForward,
  Rewind,
  Gauge,
  Loader2,
  Square,
  Type,
  Languages,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Slider } from '@/components/ui/slider';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TRANSLATE_LANGUAGES, translationMeta } from '@/lib/readerEntry';

interface ReadingToolbarProps {
  isSpeaking: boolean;
  isPaused: boolean;
  isLoading?: boolean;
  speed: number;
  fontSize: number;
  theme: 'light' | 'dark' | 'high-contrast';
  onToggleSpeech: () => void;
  onStopSpeech: () => void;
  onSpeedChange: (speed: number) => void;
  onFontSizeChange: (size: number) => void;
  onThemeToggle: () => void;
  onSkipForward: () => void;
  onSkipBackward: () => void;
  onOpenSettings: () => void;
  translateLang: string;
  onTranslateLangChange: (lang: string) => void;
  onTranslateAll: () => void;
  onHideTranslations: () => void;
  translatedCount: number;
  isTranslating: boolean;
  /** True when listening will send the text to the cloud voice service. */
  cloudVoice?: boolean;
  hasContent: boolean;
  isMobile?: boolean;
}

const iconBtn = 'w-11 h-11 rounded-md shrink-0';

export function ReadingToolbar({
  isSpeaking,
  isPaused,
  isLoading = false,
  speed,
  fontSize,
  theme,
  onToggleSpeech,
  onStopSpeech,
  onSpeedChange,
  onFontSizeChange,
  onThemeToggle,
  onSkipForward,
  onSkipBackward,
  onOpenSettings,
  translateLang,
  onTranslateLangChange,
  onTranslateAll,
  onHideTranslations,
  translatedCount,
  isTranslating,
  cloudVoice = false,
  hasContent,
  isMobile = false,
}: ReadingToolbarProps) {
  const isPlaying = isSpeaking && !isPaused;
  const active = isSpeaking || isPaused;
  const listenLabel = isLoading ? 'Loading audio' : isPlaying ? 'Pause' : isPaused ? 'Resume listening' : 'Listen';
  const themeLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  const language = translationMeta(translateLang).label;

  return (
    <div role="toolbar" aria-label="Reading controls" className={cn('flex items-center gap-1.5 flex-wrap', isMobile && 'justify-center')}>
      {/* Playback */}
      <div className={cn('flex items-center gap-0.5 rounded-lg p-0.5', isPlaying ? 'bg-primary/20 ring-2 ring-primary' : 'bg-muted')}>
        <Button variant="ghost" size="icon" onClick={onSkipBackward} disabled={!hasContent || !active} className={iconBtn} title="Skip back" aria-label="Skip back">
          <Rewind className="w-4 h-4" aria-hidden="true" />
        </Button>
        <Button
          onClick={onToggleSpeech}
          disabled={!hasContent || isLoading}
          className={cn('h-11 rounded-full gap-2 px-3 sm:px-4 text-sm font-semibold shrink-0', isLoading && 'animate-pulse')}
          title={cloudVoice && !active ? 'Listen. The cloud voice sends this text to MiniMax to make the audio.' : listenLabel}
          aria-label={listenLabel}
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : isPlaying ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
          <span className={isMobile ? 'sr-only' : ''}>{isPlaying ? 'Pause' : 'Listen'}</span>
        </Button>
        <Button variant="ghost" size="icon" onClick={onSkipForward} disabled={!hasContent || !active} className={iconBtn} title="Skip forward" aria-label="Skip forward">
          <FastForward className="w-4 h-4" aria-hidden="true" />
        </Button>
        {active && (
          <Button variant="ghost" size="icon" onClick={onStopSpeech} className={iconBtn} title="Stop listening" aria-label="Stop listening">
            <Square className="w-4 h-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {/* Speed */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-11 px-2.5 gap-1.5 shrink-0" aria-label={`Reading speed, ${speed.toFixed(1)} times`}>
            <Gauge className="w-4 h-4 hidden sm:block" aria-hidden="true" />
            <span className="text-sm font-medium tabular-nums">{speed.toFixed(1)}x</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span id="speed-label">Speed</span>
              <span className="font-medium tabular-nums">{speed.toFixed(1)}x</span>
            </div>
            <Slider aria-labelledby="speed-label" value={[speed * 10]} onValueChange={([v]) => onSpeedChange(v / 10)} min={5} max={20} step={1} />
          </div>
        </PopoverContent>
      </Popover>

      {/* Text settings */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-11 px-2.5 gap-1.5 shrink-0" aria-label="Text settings">
            <Type className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline text-sm">Text</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Text size</span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))} disabled={fontSize <= 14} className={iconBtn} aria-label="Smaller text">
                <Minus className="w-4 h-4" aria-hidden="true" />
              </Button>
              <span className="text-sm font-medium tabular-nums min-w-[44px] text-center" aria-live="polite">{fontSize}px</span>
              <Button variant="outline" size="icon" onClick={() => onFontSizeChange(Math.min(36, fontSize + 2))} disabled={fontSize >= 36} className={iconBtn} aria-label="Larger text">
                <Plus className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <Button variant="outline" onClick={onThemeToggle} className="w-full min-h-11 justify-start gap-2 text-sm">
            {theme === 'dark' ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            {themeLabel}
          </Button>
          <Button variant="outline" onClick={onOpenSettings} className="w-full min-h-11 justify-start gap-2 text-sm">
            <Settings className="w-4 h-4" aria-hidden="true" />
            Font, spacing, voice and more
          </Button>
        </PopoverContent>
      </Popover>

      {/* Translate */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" data-tour="translate-lang" className="h-11 px-2.5 gap-1.5 shrink-0" aria-label={`Translate, target language ${language}`}>
            <Languages className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline text-sm">Translate</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 max-w-[calc(100vw-1rem)] p-4 space-y-3">
          <div className="space-y-1.5">
            <label id="translate-lang-label" className="text-sm font-medium block">Translate into</label>
            <Select value={translateLang} onValueChange={onTranslateLangChange}>
              <SelectTrigger aria-labelledby="translate-lang-label" className="h-11 text-sm">
                <SelectValue placeholder="Language" />
              </SelectTrigger>
              <SelectContent>
                {TRANSLATE_LANGUAGES.map((lang) => (
                  <SelectItem key={lang.value} value={lang.value} className="text-sm">{lang.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">
            Choosing a language sends nothing. Translating sends the text to Google Translate, or to Clarity Reader’s
            translation service if Google is unavailable. The translation appears under each paragraph.
          </p>
          <Button onClick={onTranslateAll} disabled={!hasContent || isTranslating} className="w-full min-h-11 text-sm gap-2">
            {isTranslating && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {isTranslating ? 'Translating…' : `Translate this text into ${language}`}
          </Button>
          {translatedCount > 0 && (
            <Button variant="outline" onClick={onHideTranslations} className="w-full min-h-11 text-sm">
              Hide translation
            </Button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
