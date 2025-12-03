import { memo } from 'react';
import { ReadingSettings, FONT_OPTIONS, VOICE_OPTIONS } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { 
  Sun, 
  Moon, 
  Contrast,
  Highlighter,
  Type,
  AlignJustify,
  LetterText,
  Volume2,
  Focus,
  Palette,
  Zap,
  AlertTriangle
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface SettingsPanelProps {
  settings: ReadingSettings;
  onUpdateSetting: <K extends keyof ReadingSettings>(key: K, value: ReadingSettings[K]) => void;
  onReset: () => void;
}

const themes = [
  { value: 'light' as const, icon: Sun, label: 'Light' },
  { value: 'dark' as const, icon: Moon, label: 'Dark' },
  { value: 'high-contrast' as const, icon: Contrast, label: 'High' },
];

const HIGHLIGHT_COLORS = [
  { value: 'orange', label: 'Orange', color: 'hsl(25 75% 75%)' },
  { value: 'yellow', label: 'Yellow', color: 'hsl(50 80% 70%)' },
  { value: 'green', label: 'Green', color: 'hsl(140 50% 70%)' },
  { value: 'blue', label: 'Blue', color: 'hsl(210 60% 75%)' },
  { value: 'purple', label: 'Purple', color: 'hsl(280 50% 75%)' },
  { value: 'pink', label: 'Pink', color: 'hsl(330 60% 80%)' },
];

export const SettingsPanel = memo(function SettingsPanel({ settings, onUpdateSetting }: SettingsPanelProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">Reading Settings</h2>

      {/* Theme Selection */}
      <div className="space-y-1.5">
        <label className="text-xs text-muted-foreground">Color Mode</label>
        <div className="flex gap-1.5">
          {themes.map(({ value, icon: Icon, label }) => (
            <Button
              key={value}
              variant={settings.theme === value ? 'default' : 'outline'}
              size="sm"
              onClick={() => onUpdateSetting('theme', value)}
              className="flex-1 h-8 text-xs px-2"
            >
              <Icon className="w-3.5 h-3.5 mr-1" />
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Font Family */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-muted-foreground" />
          <label className="text-xs text-muted-foreground">Font</label>
        </div>
        <Select value={settings.fontFamily} onValueChange={(v) => onUpdateSetting('fontFamily', v)}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FONT_OPTIONS.map((font) => (
              <SelectItem key={font.value} value={font.value} className="text-xs">
                {font.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Voice Selection */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-muted-foreground" />
          <label className="text-xs text-muted-foreground">Reading Voice</label>
        </div>
        <Select value={settings.voiceId} onValueChange={(v) => onUpdateSetting('voiceId', v)}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VOICE_OPTIONS.map((voice) => (
              <SelectItem key={voice.id} value={voice.id} className="text-xs">
                {voice.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Font Size */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs text-muted-foreground">Font Size</label>
          <span className="text-xs font-medium tabular-nums">{settings.fontSize}px</span>
        </div>
        <Slider
          value={[settings.fontSize]}
          onValueChange={([value]) => onUpdateSetting('fontSize', value)}
          min={14}
          max={32}
          step={1}
          className="py-1"
        />
      </div>

      {/* Line Spacing */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <AlignJustify className="w-3.5 h-3.5 text-muted-foreground" />
            <label className="text-xs text-muted-foreground">Line Spacing</label>
          </div>
          <span className="text-xs font-medium tabular-nums">{settings.lineHeight.toFixed(1)}</span>
        </div>
        <Slider
          value={[settings.lineHeight * 10]}
          onValueChange={([value]) => onUpdateSetting('lineHeight', value / 10)}
          min={15}
          max={35}
          step={1}
          className="py-1"
        />
      </div>

      {/* Letter Spacing */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <LetterText className="w-3.5 h-3.5 text-muted-foreground" />
            <label className="text-xs text-muted-foreground">Letter Spacing</label>
          </div>
          <span className="text-xs font-medium tabular-nums">{settings.letterSpacing.toFixed(2)}em</span>
        </div>
        <Slider
          value={[settings.letterSpacing * 100]}
          onValueChange={([value]) => onUpdateSetting('letterSpacing', value / 100)}
          min={0}
          max={20}
          step={1}
          className="py-1"
        />
      </div>

      {/* Complex Section Indicators Toggle */}
      <div className="flex items-center justify-between py-2 px-2.5 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-amber-500/20 flex items-center justify-center">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div>
            <p className="font-medium text-xs">Complex Indicators</p>
            <p className="text-[10px] text-muted-foreground">Show difficult sections</p>
          </div>
        </div>
        <Switch
          checked={settings.showComplexIndicators}
          onCheckedChange={(checked) => onUpdateSetting('showComplexIndicators', checked)}
        />
      </div>

      {/* Highlight Keywords Toggle */}
      <div className="flex items-center justify-between py-2 px-2.5 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-accent/20 flex items-center justify-center">
            <Highlighter className="w-3.5 h-3.5 text-accent" />
          </div>
          <div>
            <p className="font-medium text-xs">Highlight Terms</p>
            <p className="text-[10px] text-muted-foreground">Show key words</p>
          </div>
        </div>
        <Switch
          checked={settings.highlightKeywords}
          onCheckedChange={(checked) => onUpdateSetting('highlightKeywords', checked)}
        />
      </div>

      {/* Highlight Color */}
      {settings.highlightKeywords && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-muted-foreground" />
            <label className="text-xs text-muted-foreground">Highlight Color</label>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {HIGHLIGHT_COLORS.map((color) => (
              <button
                key={color.value}
                onClick={() => onUpdateSetting('highlightColor', color.value)}
                className={`w-7 h-7 rounded-full border-2 transition-all ${
                  settings.highlightColor === color.value 
                    ? 'border-foreground scale-110' 
                    : 'border-transparent hover:scale-105'
                }`}
                style={{ backgroundColor: color.color }}
                title={color.label}
              />
            ))}
          </div>
        </div>
      )}

      {/* Focus Mode Toggle */}
      <div className="flex items-center justify-between py-2 px-2.5 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-primary/20 flex items-center justify-center">
            <Focus className="w-3.5 h-3.5 text-primary" />
          </div>
          <div>
            <p className="font-medium text-xs">Focus Mode</p>
            <p className="text-[10px] text-muted-foreground">Dim other paragraphs</p>
          </div>
        </div>
        <Switch
          checked={settings.focusMode}
          onCheckedChange={(checked) => onUpdateSetting('focusMode', checked)}
        />
      </div>

      {/* Bionic Reading Toggle */}
      <div className="flex items-center justify-between py-2 px-2.5 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-green-500/20 flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 text-green-600" />
          </div>
          <div>
            <p className="font-medium text-xs">Bionic Reading</p>
            <p className="text-[10px] text-muted-foreground">Bold first half of words</p>
          </div>
        </div>
        <Switch
          checked={settings.bionicReading}
          onCheckedChange={(checked) => onUpdateSetting('bionicReading', checked)}
        />
      </div>

    </div>
  );
});
