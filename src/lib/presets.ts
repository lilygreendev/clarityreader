import { READING_MODE_PRESETS, ReadingSettings } from "@/types/reading";

export type PresetId = ReadingSettings["readingMode"];

/** What each preset is called: the effect first, the familiar name kept beside it. */
export const PRESET_COPY: Record<PresetId, { title: string; familiar: string; effects: string }> = {
  default: {
    title: "Standard",
    familiar: "Default",
    effects: "Verdana at 20 px with regular spacing. Dimming and bold word beginnings are off.",
  },
  dyslexia: {
    title: "Wider spacing",
    familiar: "Dyslexia Mode",
    effects: "OpenDyslexic font at 20 px, wider letter and line spacing, other paragraphs dimmed.",
  },
  adhd: {
    title: "Focus",
    familiar: "ADHD Mode",
    effects: "Lexend font at 22 px, the first half of each word in bold, other paragraphs dimmed.",
  },
  "low-vision": {
    title: "Large print",
    familiar: "Low Vision Mode",
    effects: "Atkinson Hyperlegible font at 26 px, wide line spacing, high contrast colours.",
  },
};

/** Values a first-time reader has before choosing anything; they count as an unmodified Standard preset. */
const FACTORY_DEFAULTS: Partial<ReadingSettings> = { fontSize: 18 };

function presetSettings(id: PresetId): Partial<ReadingSettings> {
  return READING_MODE_PRESETS.find((p) => p.id === id)?.settings ?? {};
}

/** Applies a preset's own values and leaves every other setting as it was. */
export function applyPreset(settings: ReadingSettings, id: PresetId): ReadingSettings {
  return { ...settings, ...presetSettings(id), readingMode: id };
}

/** Names of the preset's values the reader has since changed. Empty means the preset is unmodified. */
export function presetChanges(settings: ReadingSettings): (keyof ReadingSettings)[] {
  const id = settings.readingMode;
  const wanted = presetSettings(id);
  return (Object.keys(wanted) as (keyof ReadingSettings)[]).filter((key) => {
    if (settings[key] === wanted[key]) return false;
    if (id === "default" && key in FACTORY_DEFAULTS && settings[key] === FACTORY_DEFAULTS[key]) return false;
    return true;
  });
}

export function isPresetCustomized(settings: ReadingSettings): boolean {
  return presetChanges(settings).length > 0;
}

/** Adds a snapshot to the undo list, skipping a repeat of the newest one and keeping the list short. */
export function pushHistory<T>(history: T[], snapshot: T, max = 20): T[] {
  if (history[history.length - 1] === snapshot) return history;
  return [...history, snapshot].slice(-max);
}
