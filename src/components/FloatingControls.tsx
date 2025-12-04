import { Button } from '@/components/ui/button';
import { 
  Play, 
  Pause, 
  ChevronUp, 
  Volume2, 
  Minus, 
  Plus,
  Sun,
  Moon,
  FastForward,
  Rewind,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Slider } from '@/components/ui/slider';

interface FloatingControlsProps {
  isSpeaking: boolean;
  isPaused: boolean;
  speed: number;
  fontSize: number;
  theme: 'light' | 'dark' | 'high-contrast';
  onToggleSpeech: () => void;
  onScrollToTop: () => void;
  onSpeedChange: (speed: number) => void;
  onFontSizeChange: (size: number) => void;
  onThemeToggle: () => void;
  onSkipForward: () => void;
  onSkipBackward: () => void;
  hasContent: boolean;
}

export function FloatingControls({
  isSpeaking,
  isPaused,
  speed,
  fontSize,
  theme,
  onToggleSpeech,
  onScrollToTop,
  onSpeedChange,
  onFontSizeChange,
  onThemeToggle,
  onSkipForward,
  onSkipBackward,
  hasContent,
}: FloatingControlsProps) {
  const isPlaying = isSpeaking && !isPaused;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      {/* Scroll to Top */}
      <Button
        variant="outline"
        size="icon"
        onClick={onScrollToTop}
        className="w-12 h-12 rounded-full shadow-lg bg-card hover:bg-muted border-2"
        title="Scroll to top"
      >
        <ChevronUp className="w-5 h-5" />
      </Button>

      {/* Main Control Panel */}
      <div className="bg-card border-2 border-border rounded-2xl shadow-2xl p-3 space-y-3">
        {/* TTS Controls Row */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onSkipBackward}
            disabled={!hasContent || (!isSpeaking && !isPaused)}
            className="w-9 h-9 rounded-lg"
            title="Skip backward"
          >
            <Rewind className="w-4 h-4" />
          </Button>
          
          {/* Main Listen Button */}
          <Button
            onClick={onToggleSpeech}
            disabled={!hasContent}
            className={cn(
              "w-14 h-14 rounded-full shadow-lg transition-all",
              isPlaying 
                ? "bg-primary hover:bg-primary/90 animate-pulse" 
                : "bg-primary hover:bg-primary/90"
            )}
            title={isPlaying ? "Pause" : "Listen"}
          >
            {isPlaying ? (
              <Pause className="w-6 h-6" />
            ) : (
              <Play className="w-6 h-6 ml-0.5" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={onSkipForward}
            disabled={!hasContent || (!isSpeaking && !isPaused)}
            className="w-9 h-9 rounded-lg"
            title="Skip forward"
          >
            <FastForward className="w-4 h-4" />
          </Button>
        </div>

        {/* Speed Control */}
        <div className="space-y-1.5 px-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Volume2 className="w-3 h-3" />
              Speed
            </span>
            <span className="font-medium tabular-nums">{speed.toFixed(1)}x</span>
          </div>
          <Slider
            value={[speed * 10]}
            onValueChange={([v]) => onSpeedChange(v / 10)}
            min={5}
            max={20}
            step={1}
            className="w-full"
          />
        </div>

        {/* Font Size Controls */}
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))}
            className="w-9 h-9 rounded-lg"
            title="Decrease font size"
          >
            <Minus className="w-4 h-4" />
          </Button>
          <span className="text-xs font-medium tabular-nums min-w-[40px] text-center">
            {fontSize}px
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => onFontSizeChange(Math.min(36, fontSize + 2))}
            className="w-9 h-9 rounded-lg"
            title="Increase font size"
          >
            <Plus className="w-4 h-4" />
          </Button>
        </div>

        {/* Theme Toggle */}
        <Button
          variant="outline"
          onClick={onThemeToggle}
          className="w-full h-9 rounded-lg text-xs"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 mr-2" />
              Light Mode
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 mr-2" />
              Dark Mode
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
