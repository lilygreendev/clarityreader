import { ReadingSettings } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { 
  Sun, 
  Moon, 
  Contrast,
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
              className="flex-1 h-7 text-xs px-2"
            >
              <Icon className="w-3 h-3 mr-1" />
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Font Size */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-xs text-muted-foreground">Font Size</label>
          <span className="text-xs font-medium tabular-nums">{settings.fontSize}px</span>
        </div>
        <Slider
          value={[settings.fontSize]}
          onValueChange={([value]) => onUpdateSetting('fontSize', value)}
          min={16}
          max={32}
          step={1}
        />
      </div>

      {/* Line Spacing */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-xs text-muted-foreground">Line Spacing</label>
          <span className="text-xs font-medium tabular-nums">{settings.lineHeight.toFixed(1)}</span>
        </div>
        <Slider
          value={[settings.lineHeight * 10]}
          onValueChange={([value]) => onUpdateSetting('lineHeight', value / 10)}
          min={15}
          max={35}
          step={1}
        />
      </div>

      {/* Letter Spacing */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-xs text-muted-foreground">Letter Spacing</label>
          <span className="text-xs font-medium tabular-nums">{settings.letterSpacing.toFixed(2)}em</span>
        </div>
        <Slider
          value={[settings.letterSpacing * 100]}
          onValueChange={([value]) => onUpdateSetting('letterSpacing', value / 100)}
          min={0}
          max={25}
          step={1}
        />
      </div>

      {/* Simplify Toggle */}
      <div className="flex items-center justify-between py-2 px-2.5 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded bg-primary/10 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
          </div>
          <div>
            <p className="font-medium text-xs">Simplify Text</p>
            <p className="text-[10px] text-muted-foreground">Easier words</p>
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
