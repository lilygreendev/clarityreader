import { ReadingSettings } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { 
  Sun, 
  Moon, 
  Contrast,
  Type,
  ArrowLeftRight,
  MoveVertical,
  Sparkles,
  RotateCcw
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

export function SettingsPanel({ settings, onUpdateSetting, onReset }: SettingsPanelProps) {
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold font-display">Reading Settings</h2>
        <Button variant="ghost" size="sm" onClick={onReset} className="text-muted-foreground h-8 px-2">
          <RotateCcw className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto">
        {/* Theme Selection */}
        <div className="space-y-3">
          <label className="text-sm font-medium text-muted-foreground">Color Mode</label>
          <div className="flex gap-2">
            {themes.map(({ value, icon: Icon, label }) => (
              <Button
                key={value}
                variant={settings.theme === value ? 'default' : 'outline'}
                size="sm"
                onClick={() => onUpdateSetting('theme', value)}
                className="flex-1"
              >
                <Icon className="w-4 h-4 mr-1.5" />
                {label}
              </Button>
            ))}
          </div>
        </div>

        {/* Font Size */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Type className="w-4 h-4" />
              Font Size
            </label>
            <span className="text-sm font-medium tabular-nums">{settings.fontSize}px</span>
          </div>
          <Slider
            value={[settings.fontSize]}
            onValueChange={([value]) => onUpdateSetting('fontSize', value)}
            min={14}
            max={28}
            step={1}
            className="w-full"
          />
        </div>

        {/* Line Spacing */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <MoveVertical className="w-4 h-4" />
              Line Spacing
            </label>
            <span className="text-sm font-medium tabular-nums">{settings.lineHeight.toFixed(1)}</span>
          </div>
          <Slider
            value={[settings.lineHeight * 10]}
            onValueChange={([value]) => onUpdateSetting('lineHeight', value / 10)}
            min={12}
            max={30}
            step={1}
            className="w-full"
          />
        </div>

        {/* Letter Spacing */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4" />
              Letter Spacing
            </label>
            <span className="text-sm font-medium tabular-nums">{settings.letterSpacing.toFixed(2)}em</span>
          </div>
          <Slider
            value={[settings.letterSpacing * 100]}
            onValueChange={([value]) => onUpdateSetting('letterSpacing', value / 100)}
            min={0}
            max={20}
            step={1}
            className="w-full"
          />
        </div>

        {/* Simplify Toggle */}
        <div className="flex items-center justify-between py-4 px-4 bg-accent/10 rounded-xl border border-accent/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-accent" />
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
    </div>
  );
}
