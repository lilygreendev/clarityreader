export type DocSource = "paste" | "sample" | "file" | "link" | "session";

export interface OpenDoc {
  text: string;
  title: string;
  source: DocSource;
  /** The saved reading this text belongs to, so a reload can link it again. */
  sessionId?: string;
}

export const DRAFT_KEY = "clearread-draft";
export const OPEN_DOC_KEY = "clearread-open-document";
export const VIEW_KEY = "clearread-view";
export const UNTITLED = "Untitled text";
export const DEFAULT_COLUMN_WIDTH = 75;

/** The one title shown above a reading. A paste has no name, so it is "Untitled text". */
export function documentTitle(source: DocSource, name?: string | null): string {
  const clean = (name || "").replace(/\s+/g, " ").trim();
  if (source === "paste") return UNTITLED;
  if (source === "sample") return "Sample text";
  if (source === "link" && clean) {
    try {
      return new URL(/^https?:\/\//i.test(clean) ? clean : `https://${clean}`).hostname.replace(/^www\./, "") || UNTITLED;
    } catch {
      return clean.slice(0, 80);
    }
  }
  return clean ? clean.slice(0, 80) : UNTITLED;
}

/**
 * CSS max-width of the reading column. The default setting keeps lines near
 * 66 characters at the reader's own type size; any other chosen width is honoured.
 */
export function readingMeasure(columnWidth: number, fontSize: number, letterSpacing: number): string {
  if (columnWidth !== DEFAULT_COLUMN_WIDTH) return `${columnWidth}%`;
  const perChar = fontSize * (0.46 + (letterSpacing || 0));
  return `${Math.round(perChar * 66 + 124)}px`;
}

export const TRANSLATE_LANGUAGES = [
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "pt", label: "Portuguese" },
  { value: "it", label: "Italian" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "ar", label: "Arabic" },
  { value: "hi", label: "Hindi" },
  { value: "ru", label: "Russian" },
  { value: "nl", label: "Dutch" },
  { value: "sv", label: "Swedish" },
  { value: "pl", label: "Polish" },
  { value: "tr", label: "Turkish" },
];

const RTL = new Set(["ar", "he", "fa", "ur"]);

/** Language name and writing direction shown with a translation. */
export function translationMeta(lang: string): { label: string; dir: "ltr" | "rtl" } {
  const code = (lang || "").toLowerCase().split("-")[0];
  return {
    label: TRANSLATE_LANGUAGES.find((l) => l.value === code)?.label || lang.toUpperCase(),
    dir: RTL.has(code) ? "rtl" : "ltr",
  };
}

export function loadOpenDoc(): OpenDoc | null {
  try {
    const doc = JSON.parse(sessionStorage.getItem(OPEN_DOC_KEY) || "null");
    return doc && typeof doc.text === "string" && doc.text.trim() ? { text: doc.text, title: doc.title || UNTITLED, source: doc.source || "paste", sessionId: typeof doc.sessionId === "string" ? doc.sessionId : undefined } : null;
  } catch {
    return null;
  }
}

export function saveOpenDoc(doc: OpenDoc | null) {
  try {
    if (doc) sessionStorage.setItem(OPEN_DOC_KEY, JSON.stringify(doc));
    else sessionStorage.removeItem(OPEN_DOC_KEY);
  } catch {
    sessionStorage.removeItem(OPEN_DOC_KEY);
  }
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Tab storage can be full; a failed write must never take the page down. */
export function safeSessionSet(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* the on-screen text is still intact */
  }
}
