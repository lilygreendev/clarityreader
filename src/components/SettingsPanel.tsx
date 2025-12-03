import { ReadingSettings } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { 
  Sun, 
  Moon, 
  Contrast,
  Type,
  MoveVertical,
  ArrowLeftRight,
  Sparkles
} from 'lucide-react';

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

export function SettingsPanel({ settings, onUpdateSetting }: SettingsPanelProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Reading Settings</h2>

      {/* Theme Selection */}
      <div className="space-y-2">
        <label className="text-sm text-muted-foreground">Color Mode</label>
        <div className="flex gap-2">
          {themes.map(({ value, icon: Icon, label }) => (
            <Button
              key={value}
              variant={settings.theme === value ? 'default' : 'outline'}
              size="sm"
              onClick={() => onUpdateSetting('theme', value)}
              className="flex-1 h-8 text-xs"
            >
              <Icon className="w-3.5 h-3.5 mr-1" />
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Font Size */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5" />
            Font Size
          </label>
          <span className="text-xs font-medium tabular-nums">{settings.fontSize}px</span>
        </div>
        <Slider
          value={[settings.fontSize]}
          onValueChange={([value]) => onUpdateSetting('fontSize', value)}
          min={14}
          max={28}
          step={1}
        />
      </div>

      {/* Line Spacing */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-sm text-muted-foreground flex items-center gap-1.5">
            <MoveVertical className="w-3.5 h-3.5" />
            Line Spacing
          </label>
          <span className="text-xs font-medium tabular-nums">{settings.lineHeight.toFixed(1)}</span>
        </div>
        <Slider
          value={[settings.lineHeight * 10]}
          onValueChange={([value]) => onUpdateSetting('lineHeight', value / 10)}
          min={12}
          max={30}
          step={1}
        />
      </div>

      {/* Letter Spacing */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-sm text-muted-foreground flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Letter Spacing
          </label>
          <span className="text-xs font-medium tabular-nums">{settings.letterSpacing.toFixed(2)}em</span>
        </div>
        <Slider
          value={[settings.letterSpacing * 100]}
          onValueChange={([value]) => onUpdateSetting('letterSpacing', value / 100)}
          min={0}
          max={20}
          step={1}
        />
      </div>

      {/* Simplify Toggle */}
      <div className="flex items-center justify-between py-2.5 px-3 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-primary" />
          </div>
          <div>
            <p className="font-medium text-sm">Simplify Text</p>
            <p className="text-xs text-muted-foreground">Break down complex sentences</p>
          </div>
        </div>
        <Switch
          checked={settings.isSimplified}
          onCheckedChange={(checked) => onUpdateSetting('isSimplified', checked)}
        />
      </div>
    </div>
  );
}
