import { memo, useId, useMemo, useState } from 'react';
import { ReadingSettings, FONT_OPTIONS, READING_MODE_PRESETS } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { TTSEngine, MINIMAX_VOICES, getVoiceAccent } from '@/hooks/useSpeech';
import { Sun, Moon, Contrast, Volume2, ChevronDown, Undo2, RotateCcw } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { PRESET_COPY, PresetId, presetChanges } from '@/lib/presets';
import { applyBionicReading, detectComplexity, extractKeywords, highlightKeywords, sanitizeHtml } from '@/utils/textProcessor';

interface SettingsPanelProps {
  settings: ReadingSettings;
  onUpdateSetting: <K extends keyof ReadingSettings>(key: K, value: ReadingSettings[K]) => void;
  onApplyPreset: (id: PresetId) => void;
  onReset: () => void;
  onUndo: () => void;
  canUndo: boolean;
  /** True when no reading is on screen, so the panel shows its own short sample. */
  showPreview: boolean;
  ttsEngine?: TTSEngine;
  onTtsEngineChange?: (engine: TTSEngine) => void;
  minimaxVoice?: string;
  onMinimaxVoiceChange?: (voice: string) => void;
  browserVoices?: SpeechSynthesisVoice[];
}

const themes = [
  { value: 'light' as const, icon: Sun, label: 'Light' },
  { value: 'dark' as const, icon: Moon, label: 'Dark' },
  { value: 'high-contrast' as const, icon: Contrast, label: 'High contrast' },
];

const HIGHLIGHT_COLORS = [
  { value: 'orange', label: 'Orange', color: 'hsl(25 75% 75%)' },
  { value: 'yellow', label: 'Yellow', color: 'hsl(50 80% 70%)' },
  { value: 'green', label: 'Green', color: 'hsl(140 50% 70%)' },
  { value: 'blue', label: 'Blue', color: 'hsl(210 60% 75%)' },
  { value: 'purple', label: 'Purple', color: 'hsl(280 50% 75%)' },
  { value: 'pink', label: 'Pink', color: 'hsl(330 60% 80%)' },
];

const CHANGE_NAMES: Partial<Record<keyof ReadingSettings, string>> = {
  fontFamily: 'font',
  fontSize: 'text size',
  lineHeight: 'line spacing',
  letterSpacing: 'letter spacing',
  bionicReading: 'bold word beginnings',
  focusMode: 'dimming',
  theme: 'colour mode',
};

// Two sentences, chosen so every aid has something to show: "first" is a signal word and the
// semicolon makes the second sentence count as a difficult passage.
const PREVIEW_SENTENCES = [
  'Reading should feel comfortable, so take your time.',
  'First, change a setting; this sample updates to show the result.',
];

const fontStack = (font: string) =>
  font === 'Atkinson Hyperlegible' ? "'Atkinson Hyperlegible', sans-serif"
    : font === 'OpenDyslexic' ? "'OpenDyslexic', cursive, sans-serif"
    : `${font}, sans-serif`;

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} asChild>
      <section>
        <h3>
          <CollapsibleTrigger className="flex items-center justify-between w-full min-h-11 text-left text-base font-semibold border-b border-muted-foreground/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">
            {title}
            <ChevronDown className={cn('w-4 h-4 transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} aria-hidden="true" />
          </CollapsibleTrigger>
        </h3>
        <CollapsibleContent>{children}</CollapsibleContent>
      </section>
    </Collapsible>
  );
}

function ToggleRow({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="py-3 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium cursor-pointer">{label}</label>
        <p id={`${id}-about`} className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0 min-h-11">
        <span aria-hidden="true" className="w-7 text-right text-sm font-medium">{checked ? 'On' : 'Off'}</span>
        <Switch id={id} aria-describedby={`${id}-about`} checked={checked} onCheckedChange={onChange} />
      </div>
    </div>
  );
}

function SliderRow({ label, value, display, min, max, step, onChange, hint }: { label: string; value: number; display: string; min: number; max: number; step: number; onChange: (value: number) => void; hint?: string }) {
  return (
    <div className="py-3 space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">{display}</span>
      </div>
      <Slider aria-label={label} value={[value]} onValueChange={([v]) => onChange(v)} min={min} max={max} step={step} className="py-2" />
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SettingsPreview({ settings }: { settings: ReadingSettings }) {
  const html = useMemo(() => PREVIEW_SENTENCES.map((sentence) => {
    let content = sentence;
    if (settings.highlightKeywords) content = highlightKeywords(content, extractKeywords(sentence));
    if (settings.bionicReading) content = applyBionicReading(content);
    return sanitizeHtml(content);
  }), [settings.highlightKeywords, settings.bionicReading]);

  return (
    <section aria-label="Preview of your settings" data-testid="settings-preview" className="space-y-2">
      <h3 className="text-sm font-medium">Preview</h3>
      <div
        className="rounded-lg bg-card px-3 overflow-hidden break-words"
        style={{
          fontSize: `${settings.fontSize}px`,
          letterSpacing: `${settings.letterSpacing}em`,
          lineHeight: settings.lineHeight,
          wordSpacing: `${settings.wordSpacing || 0.15}em`,
          fontFamily: fontStack(settings.fontFamily),
        }}
      >
        {PREVIEW_SENTENCES.map((sentence, i) => {
          const marked = settings.showComplexIndicators && detectComplexity(sentence);
          return (
            <div key={sentence} className={cn('reading-chunk', marked && 'complex', settings.focusMode && i > 0 && 'opacity-30')}>
              {marked && <p className="mb-1 text-xs" style={{ letterSpacing: 'normal', lineHeight: 1.4 }}>Difficult passage</p>}
              <p dangerouslySetInnerHTML={{ __html: html[i] }} />
            </div>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">Sample text. Once you open something to read, changes show in your own text instead.</p>
    </section>
  );
}

export const SettingsPanel = memo(function SettingsPanel({ settings, onUpdateSetting, onApplyPreset, onReset, onUndo, canUndo, showPreview, ttsEngine = 'minimax', onTtsEngineChange, minimaxVoice = 'female-chengshu', onMinimaxVoiceChange, browserVoices = [] }: SettingsPanelProps) {
  const [status, setStatus] = useState('');
  const changes = presetChanges(settings);
  const activeCopy = PRESET_COPY[settings.readingMode];

  const previewVoice = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance('Hello, this is how I sound when reading to you.');
    utterance.lang = 'en-US';
    const voiceId = settings.voiceId;
    const match = voiceId && voiceId !== 'default'
      ? window.speechSynthesis.getVoices().find(v => v.name === voiceId)
      : browserVoices[0];
    if (match) {
      utterance.voice = match;
      utterance.lang = match.lang || 'en-US';
    }
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="space-y-5">
      {/* Presets */}
      <section aria-labelledby="presets-heading" className="space-y-2">
        <h2 id="presets-heading" className="text-base font-semibold">Presets</h2>
        <p className="text-sm text-muted-foreground">A preset sets font, size and spacing together. You can change anything afterwards.</p>
        <div className="space-y-2">
          {READING_MODE_PRESETS.map((preset) => {
            const copy = PRESET_COPY[preset.id];
            const isActive = settings.readingMode === preset.id;
            const customized = isActive && changes.length > 0;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                data-preset={preset.id}
                onClick={() => {
                  onApplyPreset(preset.id);
                  setStatus(`${copy.title} applied. You can undo this.`);
                }}
                className={cn(
                  'w-full min-h-11 px-3 py-2.5 rounded-lg border-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  isActive ? 'border-primary bg-primary/10' : 'border-transparent bg-muted/60 hover:bg-muted',
                )}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{copy.title}</span>
                  {isActive && (
                    <span className="text-xs font-semibold shrink-0" data-testid="preset-state">{customized ? 'Customized' : 'Selected'}</span>
                  )}
                </span>
                <span className="block text-sm text-muted-foreground">Also called {copy.familiar}</span>
                <span className="block text-sm mt-1">{copy.effects}</span>
              </button>
            );
          })}
        </div>
        {changes.length > 0 && (
          <p className="text-sm" data-testid="preset-changes">
            You changed {changes.map(key => CHANGE_NAMES[key] || key).join(', ')} since choosing {activeCopy.title}. Select {activeCopy.title} again to restore it.
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            variant="outline"
            disabled={!canUndo}
            onClick={() => { onUndo(); setStatus('Last change undone.'); }}
            className="min-h-11 gap-2 text-sm"
          >
            <Undo2 className="w-4 h-4" aria-hidden="true" />
            Undo last change
          </Button>
          <Button
            variant="outline"
            onClick={() => { onReset(); setStatus('Settings reset to defaults. You can undo this.'); }}
            className="min-h-11 gap-2 text-sm"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Reset to defaults
          </Button>
        </div>
        <p role="status" aria-live="polite" className="text-sm min-h-5">{status}</p>
      </section>

      {showPreview ? (
        <SettingsPreview settings={settings} />
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="settings-inplace-note">Changes show in your text straight away, and your place in it is kept.</p>
      )}

      <Section title="Appearance">
        <div className="py-3 space-y-2">
          <p id="colour-mode-label" className="text-sm font-medium">Colour mode</p>
          <div role="group" aria-labelledby="colour-mode-label" className="grid grid-cols-3 gap-1.5">
            {themes.map(({ value, icon: Icon, label }) => (
              <Button
                key={value}
                variant={settings.theme === value ? 'default' : 'outline'}
                aria-pressed={settings.theme === value}
                onClick={() => onUpdateSetting('theme', value)}
                className="h-auto min-h-11 flex-col gap-1 px-1 py-2 text-xs whitespace-normal leading-tight"
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="py-3 space-y-2">
          <label id="font-label" className="block text-sm font-medium">Font</label>
          <Select value={settings.fontFamily} onValueChange={(v) => onUpdateSetting('fontFamily', v)}>
            <SelectTrigger aria-labelledby="font-label" className="h-11 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FONT_OPTIONS.map((font) => (
                <SelectItem key={font.value} value={font.value} className="text-sm">{font.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Section>

      <Section title="Typography" defaultOpen={false}>
        <div className="divide-y divide-border">
          <SliderRow label="Text size" value={settings.fontSize} display={`${settings.fontSize}px`} min={14} max={36} step={1} onChange={(v) => onUpdateSetting('fontSize', v)} />
          <SliderRow label="Line spacing" value={Math.round(settings.lineHeight * 10)} display={settings.lineHeight.toFixed(1)} min={15} max={35} step={1} onChange={(v) => onUpdateSetting('lineHeight', v / 10)} />
          <SliderRow label="Letter spacing" value={Math.round(settings.letterSpacing * 100)} display={`${settings.letterSpacing.toFixed(2)}em`} min={0} max={20} step={1} onChange={(v) => onUpdateSetting('letterSpacing', v / 100)} />
          <SliderRow label="Column width" value={settings.columnWidth} display={`${settings.columnWidth}%`} min={50} max={100} step={5} onChange={(v) => onUpdateSetting('columnWidth', v)} hint="At 75% the reader keeps lines to about 65 characters. Any other value is used exactly." />
        </div>
      </Section>

      <Section title="Voice" defaultOpen={false}>
        <div className="py-3 space-y-2">
          <p id="voice-source-label" className="text-sm font-medium">Voice source</p>
          <div role="group" aria-labelledby="voice-source-label" className="grid grid-cols-2 gap-1.5">
            <Button variant={ttsEngine === 'minimax' ? 'default' : 'outline'} aria-pressed={ttsEngine === 'minimax'} onClick={() => onTtsEngineChange?.('minimax')} className="min-h-11 text-sm">
              MiniMax AI
            </Button>
            <Button variant={ttsEngine === 'browser' ? 'default' : 'outline'} aria-pressed={ttsEngine === 'browser'} onClick={() => onTtsEngineChange?.('browser')} className="min-h-11 text-sm">
              Browser
            </Button>
          </div>
        </div>

        {ttsEngine === 'minimax' && (
          <div className="py-3 space-y-2">
            <label id="minimax-voice-label" className="block text-sm font-medium">MiniMax voice</label>
            <Select value={minimaxVoice} onValueChange={(v) => onMinimaxVoiceChange?.(v)}>
              <SelectTrigger aria-labelledby="minimax-voice-label" className="h-11 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MINIMAX_VOICES.map((voice) => (
                  <SelectItem key={voice.id} value={voice.id} className="text-sm">{voice.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {ttsEngine === 'browser' && (
          <div className="py-3 space-y-2">
            <label id="browser-voice-label" className="block text-sm font-medium">Browser voice</label>
            {browserVoices.length === 0 ? (
              <p className="text-sm text-muted-foreground">Loading voices…</p>
            ) : (
              <div className="flex gap-1.5">
                <div className="flex-1 min-w-0">
                  <Select value={settings.voiceId} onValueChange={(v) => onUpdateSetting('voiceId', v)}>
                    <SelectTrigger aria-labelledby="browser-voice-label" className="h-11 text-sm">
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
                        return (
                          <SelectItem key={voice.voiceURI} value={voice.name} className="text-sm">
                            {qualityLabel ? `${qualityLabel} ` : ''}{name} <span className="text-muted-foreground ml-1">({getVoiceAccent(voice)})</span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <Button variant="outline" className="h-11 w-11 px-0 shrink-0" aria-label="Preview voice" title="Preview voice" onClick={previewVoice}>
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title="Reading Aids">
        <div className="divide-y divide-border">
          <ToggleRow
            label="Mark difficult passages"
            description="Marks a paragraph that has a very long word, a formal linking word such as “notwithstanding”, a colon or semicolon, or sentences averaging more than 25 words. It counts words and punctuation; it does not judge meaning."
            checked={settings.showComplexIndicators}
            onChange={(checked) => onUpdateSetting('showComplexIndicators', checked)}
          />
          <div>
            <ToggleRow
              label="Highlight signal words"
              description="Colours a fixed list of signpost words, such as “important”, “first”, “finally” and “summary”. It does not pick out the main ideas of your text."
              checked={settings.highlightKeywords}
              onChange={(checked) => onUpdateSetting('highlightKeywords', checked)}
            />
            {settings.highlightKeywords && (
              <div className="pb-3 space-y-2">
                <p id="highlight-colour-label" className="text-sm font-medium">Highlight colour</p>
                <div role="group" aria-labelledby="highlight-colour-label" className="flex gap-2 flex-wrap">
                  {HIGHLIGHT_COLORS.map((color) => (
                    <button
                      key={color.value}
                      type="button"
                      onClick={() => onUpdateSetting('highlightColor', color.value)}
                      aria-label={color.label}
                      aria-pressed={settings.highlightColor === color.value}
                      title={color.label}
                      className={cn(
                        'w-9 h-9 rounded-full border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        settings.highlightColor === color.value ? 'border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-background' : 'border-muted-foreground',
                      )}
                      style={{ backgroundColor: color.color }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
          <ToggleRow
            label="Dim other paragraphs"
            description="Also called Focus mode. Fades every paragraph except the one you are on."
            checked={settings.focusMode}
            onChange={(checked) => onUpdateSetting('focusMode', checked)}
          />
          <ToggleRow
            label="Bold word beginnings"
            description="Also called bionic reading. Shows the first half of each word in bold."
            checked={settings.bionicReading}
            onChange={(checked) => onUpdateSetting('bionicReading', checked)}
          />
        </div>
      </Section>
    </div>
  );
});
