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
  Sparkles,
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
  onSimplifyAll?: () => void;
  isSimplifyingAll?: boolean;
}

export function ReadingToolbar({
  isSpeaking,
  isPaused,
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
  onSimplifyAll,
  isSimplifyingAll,
}: ReadingToolbarProps) {
  const isPlaying = isSpeaking && !isPaused;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* TTS Controls */}
      <div className={cn(
        "flex items-center gap-1 rounded-lg p-1 transition-all",
        isPlaying ? "bg-primary/20 ring-2 ring-primary/50" : "bg-muted/50"
      )}>
        <Button
          variant="ghost"
          size="icon"
          onClick={onSkipBackward}
          disabled={!hasContent || (!isSpeaking && !isPaused)}
          className="w-8 h-8 rounded-md"
          title="Skip backward"
        >
          <Rewind className="w-4 h-4" />
        </Button>
        
        <Button
          onClick={onToggleSpeech}
          disabled={!hasContent}
          size="icon"
          className={cn(
            "w-10 h-10 rounded-full transition-all",
            isPlaying && "bg-primary text-primary-foreground shadow-lg shadow-primary/30"
          )}
          title={isPlaying ? "Pause" : "Listen"}
        >
          {isPlaying ? (
            <Pause className="w-5 h-5" />
          ) : (
            <Play className="w-5 h-5 ml-0.5" />
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onSkipForward}
          disabled={!hasContent || (!isSpeaking && !isPaused)}
          className="w-8 h-8 rounded-md"
          title="Skip forward"
        >
          <FastForward className="w-4 h-4" />
        </Button>
      </div>

      {/* Playing indicator */}
      {isPlaying && (
        <div className="flex items-center gap-1.5 px-2 py-1 bg-primary/10 rounded-full">
          <div className="flex gap-0.5">
            <span className="w-1 h-3 bg-primary rounded-full animate-pulse" style={{ animationDelay: '0ms' }} />
            <span className="w-1 h-4 bg-primary rounded-full animate-pulse" style={{ animationDelay: '150ms' }} />
            <span className="w-1 h-2 bg-primary rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
          </div>
          <span className="text-xs font-medium text-primary">Playing</span>
        </div>
      )}

      {/* Speed Control */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 px-3 gap-2">
            <Volume2 className="w-4 h-4" />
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
              value={[speed * 10]}
              onValueChange={([v]) => onSpeedChange(v / 10)}
              min={5}
              max={20}
              step={1}
            />
          </div>
        </PopoverContent>
      </Popover>

      {/* Divider */}
      <div className="w-px h-6 bg-border" />

      {/* Font Size Controls */}
      <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))}
          className="w-8 h-8 rounded-md"
          title="Decrease font size"
        >
          <Minus className="w-4 h-4" />
        </Button>
        <span className="text-xs font-medium tabular-nums min-w-[36px] text-center">
          {fontSize}px
        </span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onFontSizeChange(Math.min(36, fontSize + 2))}
          className="w-8 h-8 rounded-md"
          title="Increase font size"
        >
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      {/* Divider */}
      <div className="w-px h-6 bg-border" />

      {/* Theme Toggle */}
      <Button
        variant="outline"
        size="sm"
        onClick={onThemeToggle}
        className="h-9 px-3 gap-2"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="w-4 h-4" />
            <span className="text-xs">Light</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4" />
            <span className="text-xs">Dark</span>
          </>
        )}
      </Button>

      {/* Simplify All Button */}
      {onSimplifyAll && hasContent && (
        <>
          <div className="w-px h-6 bg-border" />
          <Button
            variant="outline"
            size="sm"
            onClick={onSimplifyAll}
            disabled={isSimplifyingAll}
            className="h-9 px-3 gap-2"
            title="Simplify all text"
          >
            {isSimplifyingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span className="text-xs">Simplify All</span>
          </Button>
        </>
      )}
    </div>
  );
}
