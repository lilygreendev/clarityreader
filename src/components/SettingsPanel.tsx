import { toast } from 'sonner';
import { getSynth, NO_VOICE_MESSAGE } from '@/hooks/useSpeech';
import { memo, useState } from 'react';
import { ReadingSettings, FONT_OPTIONS, READING_MODE_PRESETS } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';

import { TTSEngine, MINIMAX_VOICES, getVoiceAccent } from '@/hooks/useSpeech';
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
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Columns,
  Eye,
  Brain,
  Sparkles,
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';

interface SettingsPanelProps {
  settings: ReadingSettings;
  onUpdateSetting: <K extends keyof ReadingSettings>(key: K, value: ReadingSettings[K]) => void;
  onReset: () => void;
  ttsEngine?: TTSEngine;
  onTtsEngineChange?: (engine: TTSEngine) => void;
  minimaxVoice?: string;
  onMinimaxVoiceChange?: (voice: string) => void;
  browserVoices?: SpeechSynthesisVoice[];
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

interface CollapsibleSectionProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function CollapsibleSection({ title, icon, children, defaultOpen = true }: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  
  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger className="flex items-center justify-between w-full py-2 px-3 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors">
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-medium">{title}</span>
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-3 space-y-3">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

export const SettingsPanel = memo(function SettingsPanel({ settings, onUpdateSetting, ttsEngine = 'minimax', onTtsEngineChange, minimaxVoice = 'female-chengshu', onMinimaxVoiceChange, browserVoices = [] }: SettingsPanelProps) {
  const [showPreviewTooltip, setShowPreviewTooltip] = useState(false);
  const handlePresetChange = (presetId: string) => {
    const preset = READING_MODE_PRESETS.find(p => p.id === presetId);
    if (preset) {
      onUpdateSetting('readingMode', preset.id);
      Object.entries(preset.settings).forEach(([key, value]) => {
        onUpdateSetting(key as keyof ReadingSettings, value);
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Reading Mode Presets */}
      <div className="space-y-2">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary-strong" />
          Quick Presets
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {READING_MODE_PRESETS.map((preset) => {
            const isActive = settings.readingMode === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => handlePresetChange(preset.id)}
                aria-pressed={isActive}
                className={cn(
                  "p-3 rounded-lg border-2 text-left transition-all hover:shadow-md",
                  isActive 
                    ? "border-primary bg-primary/10" 
                    : "border-border hover:border-primary/50"
                )}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  {preset.id === 'dyslexia' && <Type className="w-4 h-4 text-purple-500" />}
                  {preset.id === 'adhd' && <Brain className="w-4 h-4 text-green-500" />}
                  {preset.id === 'low-vision' && <Eye className="w-4 h-4 text-blue-500" />}
                  {preset.id === 'default' && <Sun className="w-4 h-4 text-amber-500" />}
                  <span className="font-medium text-sm">{preset.name}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-tight">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Appearance Section */}
      <CollapsibleSection 
        title="Appearance" 
        icon={<Palette className="w-4 h-4 text-muted-foreground" />}
        defaultOpen={true}
      >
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
                className="flex-1 h-9 text-xs px-2"
              >
                <Icon className="w-4 h-4 mr-1.5" />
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
            <SelectTrigger aria-label="Font" className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FONT_OPTIONS.map((font) => (
                <SelectItem key={font.value} value={font.value} className="text-sm">
                  {font.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CollapsibleSection>

      {/* Typography Section */}
      <CollapsibleSection 
        title="Typography" 
        icon={<Type className="w-4 h-4 text-muted-foreground" />}
        defaultOpen={false}
      >
        {/* Font Size */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs text-muted-foreground">Font Size</label>
            <span className="text-xs font-medium tabular-nums bg-muted px-2 py-0.5 rounded">{settings.fontSize}px</span>
          </div>
          <Slider
            aria-label="Font size"
            value={[settings.fontSize]}
            onValueChange={([value]) => onUpdateSetting('fontSize', value)}
            min={14}
            max={36}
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
            <span className="text-xs font-medium tabular-nums bg-muted px-2 py-0.5 rounded">{settings.lineHeight.toFixed(1)}</span>
          </div>
          <Slider
            aria-label="Line spacing"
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
            <span className="text-xs font-medium tabular-nums bg-muted px-2 py-0.5 rounded">{settings.letterSpacing.toFixed(2)}em</span>
          </div>
          <Slider
            aria-label="Letter spacing"
            value={[settings.letterSpacing * 100]}
            onValueChange={([value]) => onUpdateSetting('letterSpacing', value / 100)}
            min={0}
            max={20}
            step={1}
            className="py-1"
          />
        </div>

        {/* Column Width */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Columns className="w-3.5 h-3.5 text-muted-foreground" />
              <label className="text-xs text-muted-foreground">Column Width</label>
            </div>
            <span className="text-xs font-medium tabular-nums bg-muted px-2 py-0.5 rounded">{settings.columnWidth}%</span>
          </div>
          <Slider
            aria-label="Column width"
            value={[settings.columnWidth]}
            onValueChange={([value]) => onUpdateSetting('columnWidth', value)}
            min={50}
            max={100}
            step={5}
            className="py-1"
          />
        </div>
      </CollapsibleSection>

      {/* Voice Section */}
      <CollapsibleSection 
        title="Voice" 
        icon={<Volume2 className="w-4 h-4 text-muted-foreground" />}
        defaultOpen={false}
      >
        {/* TTS Engine Toggle */}
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">TTS Engine</label>
          <div className="flex gap-1.5">
            <Button
              variant={ttsEngine === 'minimax' ? 'default' : 'outline'}
              size="sm"
              onClick={() => onTtsEngineChange?.('minimax')}
              className="flex-1 h-9 text-xs"
            >
              <Sparkles className="w-3.5 h-3.5 mr-1" />
              MiniMax AI
            </Button>
            <Button
              variant={ttsEngine === 'browser' ? 'default' : 'outline'}
              size="sm"
              onClick={() => onTtsEngineChange?.('browser')}
              className="flex-1 h-9 text-xs"
            >
              <Volume2 className="w-3.5 h-3.5 mr-1" />
              Browser
            </Button>
          </div>
        </div>

        {/* MiniMax Voice Selection */}
        {ttsEngine === 'minimax' && (
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">MiniMax Voice</label>
            <Select value={minimaxVoice} onValueChange={(v) => onMinimaxVoiceChange?.(v)}>
              <SelectTrigger aria-label="MiniMax voice" className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MINIMAX_VOICES.map((voice) => (
                  <SelectItem key={voice.id} value={voice.id} className="text-sm">
                    {voice.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Browser Voice Selection */}
        {ttsEngine === 'browser' && (
          <div className="space-y-1.5">
            <label className="text-xs text-muted-foreground">Browser Voice</label>
            {browserVoices.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">Loading voices...</p>
            ) : (
              <div className="flex gap-1.5">
                <div className="flex-1">
                  <Select value={settings.voiceId} onValueChange={(v) => onUpdateSetting('voiceId', v)}>
                    <SelectTrigger aria-label="Browser voice" className="h-9 text-sm">
                      <SelectValue placeholder="Select a voice" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default" className="text-sm">Auto (Best Quality)</SelectItem>
                      {browserVoices.map((voice) => {
                        const name = voice.name;
                        const isEnhanced = name.toLowerCase().includes('enhanced');
                        const isPremium = name.toLowerCase().includes('premium');
                        const isSiri = name.toLowerCase().includes('siri');
                        const qualityLabel = isPremium ? '★' : isEnhanced ? '✦' : isSiri ? '◆' : '';
                        const accent = getVoiceAccent(voice);
                        return (
                          <SelectItem key={voice.voiceURI} value={voice.name} className="text-sm">
                            {qualityLabel ? `${qualityLabel} ` : ''}{name} <span className="text-muted-foreground ml-1">({accent})</span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div className="relative">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 px-2.5 shrink-0 group/preview"
                    onMouseEnter={() => setShowPreviewTooltip(true)}
                    onMouseLeave={() => setShowPreviewTooltip(false)}
                    onClick={() => {
                      const synth = getSynth();
                      if (!synth) {
                        toast.error(NO_VOICE_MESSAGE, { id: 'speech-problem' });
                      } else {
                        synth.cancel();
                        const utterance = new SpeechSynthesisUtterance('Hello, this is how I sound when reading to you.');
                        utterance.lang = 'en-US';
                        const voiceId = settings.voiceId;
                        if (voiceId && voiceId !== 'default') {
                          const match = synth.getVoices().find(v => v.name === voiceId);
                          if (match) {
                            utterance.voice = match;
                            utterance.lang = match.lang || 'en-US';
                          }
                        } else {
                          const best = browserVoices[0];
                          if (best) {
                            utterance.voice = best;
                            utterance.lang = best.lang || 'en-US';
                          }
                        }
                        synth.speak(utterance);
                      }
                    }}
                  >
                    <Volume2 className="w-4 h-4" />
                  </Button>
                  {showPreviewTooltip && (
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-popover border border-border rounded text-[10px] text-popover-foreground whitespace-nowrap shadow-md pointer-events-none">
                      Preview voice
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </CollapsibleSection>

      {/* Reading Aids Section */}
      <CollapsibleSection 
        title="Reading Aids" 
        icon={<Zap className="w-4 h-4 text-muted-foreground" />}
        defaultOpen={true}
      >
        {/* Complex Section Indicators Toggle */}
        <div className="flex items-center justify-between py-2 px-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <p className="font-medium text-sm">Complex Indicators</p>
              <p className="text-[10px] text-muted-foreground">Show difficult sections</p>
            </div>
          </div>
          <Switch
            aria-label="Complex indicators"
            checked={settings.showComplexIndicators}
            onCheckedChange={(checked) => onUpdateSetting('showComplexIndicators', checked)}
          />
        </div>

        {/* Highlight Keywords Toggle */}
        <div className="flex items-center justify-between py-2 px-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
              <Highlighter className="w-4 h-4 text-accent" />
            </div>
            <div>
              <p className="font-medium text-sm">Highlight Terms</p>
              <p className="text-[10px] text-muted-foreground">Show key words</p>
            </div>
          </div>
          <Switch
            aria-label="Keyword highlights"
            checked={settings.highlightKeywords}
            onCheckedChange={(checked) => onUpdateSetting('highlightKeywords', checked)}
          />
        </div>

        {/* Highlight Color */}
        {settings.highlightKeywords && (
          <div className="space-y-1.5 pl-3">
            <div className="flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-muted-foreground" />
              <label className="text-xs text-muted-foreground">Highlight Color</label>
            </div>
            <div className="flex gap-2 flex-wrap">
              {HIGHLIGHT_COLORS.map((color) => (
                <button
                  key={color.value}
                  onClick={() => onUpdateSetting('highlightColor', color.value)}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${
                    settings.highlightColor === color.value 
                      ? 'border-foreground scale-110 shadow-md' 
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.color }}
                  title={color.label}
                  aria-label={`${color.label} highlight`}
                  aria-pressed={settings.highlightColor === color.value}
                />
              ))}
            </div>
          </div>
        )}

        {/* Focus Mode Toggle */}
        <div className="flex items-center justify-between py-2 px-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
              <Focus className="w-4 h-4 text-primary-strong" />
            </div>
            <div>
              <p className="font-medium text-sm">Focus Mode</p>
              <p className="text-[10px] text-muted-foreground">Dim other paragraphs</p>
            </div>
          </div>
          <Switch
            aria-label="Focus mode"
            checked={settings.focusMode}
            onCheckedChange={(checked) => onUpdateSetting('focusMode', checked)}
          />
        </div>

        {/* Bionic Reading Toggle */}
        <div className="flex items-center justify-between py-2 px-3 bg-muted/50 rounded-lg">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-green-500/20 flex items-center justify-center">
              <Zap className="w-4 h-4 text-green-600" />
            </div>
            <div>
              <p className="font-medium text-sm">Bionic Reading</p>
              <p className="text-[10px] text-muted-foreground">Bold first half of words</p>
            </div>
          </div>
          <Switch
            aria-label="Bionic reading"
            checked={settings.bionicReading}
            onCheckedChange={(checked) => onUpdateSetting('bionicReading', checked)}
          />
        </div>
      </CollapsibleSection>
    </div>
  );
});
