import { describe, expect, test } from "bun:test";
import { applyPreset, isPresetCustomized, presetChanges, pushHistory, PRESET_COPY } from "./presets";
import { DEFAULT_SETTINGS } from "@/hooks/useReadingSettings";
import { READING_MODE_PRESETS } from "@/types/reading";

describe("reading presets", () => {
  test("the four presets keep their ids and familiar names", () => {
    expect(READING_MODE_PRESETS.map((p) => p.id)).toEqual(["default", "dyslexia", "adhd", "low-vision"]);
    expect(Object.values(PRESET_COPY).map((p) => p.familiar)).toEqual(["Default", "Dyslexia Mode", "ADHD Mode", "Low Vision Mode"]);
  });

  test("first-time defaults are unchanged and count as an unmodified Standard preset", () => {
    expect(DEFAULT_SETTINGS.fontSize).toBe(18);
    expect(DEFAULT_SETTINGS.readingMode).toBe("default");
    expect(isPresetCustomized(DEFAULT_SETTINGS)).toBe(false);
  });

  test("each preset is unmodified right after it is applied and leaves other settings alone", () => {
    const base = { ...DEFAULT_SETTINGS, highlightKeywords: true, columnWidth: 60, lastTranslateLang: "fr" };
    for (const preset of READING_MODE_PRESETS) {
      const next = applyPreset(base, preset.id);
      expect(next.readingMode).toBe(preset.id);
      expect(isPresetCustomized(next)).toBe(false);
      expect(next.highlightKeywords).toBe(true);
      expect(next.columnWidth).toBe(60);
      expect(next.lastTranslateLang).toBe("fr");
    }
  });

  test("changing one of a preset's values marks it customized; other aids do not", () => {
    const focus = applyPreset(DEFAULT_SETTINGS, "adhd");
    expect(presetChanges({ ...focus, bionicReading: false })).toEqual(["bionicReading"]);
    expect(isPresetCustomized({ ...focus, showComplexIndicators: true })).toBe(false);
    expect(isPresetCustomized({ ...applyPreset(DEFAULT_SETTINGS, "low-vision"), theme: "light" })).toBe(true);
  });

  test("undo history skips repeats and stays short", () => {
    const a = { n: 1 }, b = { n: 2 };
    expect(pushHistory(pushHistory([], a), a)).toEqual([a]);
    expect(pushHistory([a], b)).toEqual([a, b]);
    expect(pushHistory([a, b], { n: 3 }, 2)).toEqual([b, { n: 3 }]);
  });
});
