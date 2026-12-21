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
  Volume2,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Slider } from '@/components/ui/slider';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

interface ReadingToolbarProps {
  isSpeaking: boolean;
  isPaused: boolean;
  isLoading?: boolean;
  speed: number;
  fontSize: number;
  theme: 'light' | 'dark' | 'high-contrast';
  onToggleSpeech: () => void;
  onSpeedChange: (speed: number) => void;
  onFontSizeChange: (size: number) => void;
  onThemeToggle: () => void;
  onSkipForward: () => void;
  onSkipBackward: () => void;
  hasContent: boolean;
  isMobile?: boolean;
}

export function ReadingToolbar({
  isSpeaking,
  isPaused,
  isLoading = false,
  speed,
  fontSize,
  theme,
  onToggleSpeech,
  onSpeedChange,
  onFontSizeChange,
  onThemeToggle,
  onSkipForward,
  onSkipBackward,
  hasContent,
  isMobile = false,
}: ReadingToolbarProps) {
  const isPlaying = isSpeaking && !isPaused;

  return (
    <div className={cn("flex items-center gap-1.5 sm:gap-2 flex-wrap", isMobile && "w-full justify-center")}>
      {/* TTS Controls */}
      <div className={cn(
        "flex items-center gap-0.5 sm:gap-1 rounded-lg p-0.5 sm:p-1 transition-all",
        isPlaying ? "bg-primary/20 ring-2 ring-primary/50" : "bg-muted/50"
      )}>
        <Button
          variant="ghost"
          size="icon"
          onClick={onSkipBackward}
          disabled={!hasContent || (!isSpeaking && !isPaused)}
          className={cn("rounded-md", isMobile ? "w-11 h-11" : "w-8 h-8")}
          title="Skip backward"
        >
          <Rewind className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
        </Button>
        
        <Button
          onClick={onToggleSpeech}
          disabled={!hasContent || isLoading}
          size="icon"
          className={cn(
            "rounded-full transition-all",
            isMobile ? "w-11 h-11" : "w-10 h-10",
            isLoading && "animate-pulse",
            isPlaying && "bg-primary text-primary-foreground shadow-lg shadow-primary/30"
          )}
          title={isLoading ? "Loading audio..." : isPlaying ? "Pause" : isPaused ? "Resume" : "Listen"}
        >
          {isLoading ? (
            <Loader2 className={cn("animate-spin", isMobile ? "w-4 h-4" : "w-5 h-5")} />
          ) : isPlaying ? (
            <Pause className={isMobile ? "w-4 h-4" : "w-5 h-5"} />
          ) : (
            <Play className={cn("ml-0.5", isMobile ? "w-4 h-4" : "w-5 h-5")} />
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onSkipForward}
          disabled={!hasContent || (!isSpeaking && !isPaused)}
          className={cn("rounded-md", isMobile ? "w-11 h-11" : "w-8 h-8")}
          title="Skip forward"
        >
          <FastForward className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
        </Button>
      </div>

      {/* Speed Control */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className={cn("gap-1.5", isMobile ? "h-11 px-2" : "h-9 px-3")}>
            <Volume2 className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
            <span className="text-xs font-medium tabular-nums">{speed.toFixed(1)}x</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-48 p-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Speed</span>
              <span className="font-medium tabular-nums">{speed.toFixed(1)}x</span>
            </div>
            <Slider
              aria-label="Reading speed"
              value={[speed * 10]}
              onValueChange={([v]) => onSpeedChange(v / 10)}
              min={5}
              max={20}
              step={1}
            />
          </div>
        </PopoverContent>
      </Popover>

      {/* Divider - hide on mobile */}
      {!isMobile && <div className="hidden lg:block w-px h-6 bg-border" />}

      {/* Font Size Controls */}
      <div className={cn("flex items-center gap-0.5 sm:gap-1 bg-muted/50 rounded-lg p-0.5 sm:p-1")}>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))}
          className={cn("rounded-md", isMobile ? "w-11 h-11" : "w-8 h-8")}
          title="Decrease font size"
        >
          <Minus className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
        </Button>
        <span className={cn("font-medium tabular-nums text-center", isMobile ? "text-xs min-w-[32px]" : "text-xs min-w-[36px]")}>
          {fontSize}px
        </span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onFontSizeChange(Math.min(36, fontSize + 2))}
          className={cn("rounded-md", isMobile ? "w-11 h-11" : "w-8 h-8")}
          title="Increase font size"
        >
          <Plus className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
        </Button>
      </div>

      {/* Divider - hide on mobile */}
      {!isMobile && <div className="hidden lg:block w-px h-6 bg-border" />}

      {/* Theme Toggle */}
      <Button
        variant="outline"
        size="sm"
        aria-label={theme === "dark" ? "Light theme" : "Dark theme"}
        onClick={onThemeToggle}
        className={cn("gap-1.5", isMobile ? "h-11 px-2" : "h-9 px-3")}
      >
        {theme === 'dark' ? (
          <>
            <Sun className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
            {!isMobile && <span className="hidden lg:inline text-xs">Light</span>}
          </>
        ) : (
          <>
            <Moon className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
            {!isMobile && <span className="hidden lg:inline text-xs">Dark</span>}
          </>
        )}
      </Button>
    </div>
  );
}
