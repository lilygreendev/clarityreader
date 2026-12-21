import { SavedWord } from "@/types/reading";

export interface DefinitionSense {
  partOfSpeech?: string;
  text: string;
}

export interface ParsedDefinition {
  word?: string;
  pronunciation?: string;
  senses: DefinitionSense[];
  examples: string[];
  notes: { label: string; text: string }[];
}

const PARTS_OF_SPEECH = /^(noun|verb|adjective|adverb|pronoun|preposition|conjunction|interjection|determiner|article|exclamation|abbreviation|numeral|prefix|suffix|phrase|idiom|proper noun|phrasal verb)(\s+\d+)?$/i;

const clean = (s: string) => s.replace(/\*+/g, "").replace(/\s+/g, " ").trim();

/** Reads the stored "**Label**: text" definition format into parts, so the word is shown once. */
export function parseDefinition(markdown: string): ParsedDefinition {
  const parsed: ParsedDefinition = { senses: [], examples: [], notes: [] };
  const parts = (markdown || "").split(/\*\*([^*\n]+)\*\*\s*:\s*/);
  const lead = clean(parts[0] || "");
  if (parts.length === 1) {
    if (lead) parsed.senses.push({ text: lead });
    return parsed;
  }
  if (lead) parsed.senses.push({ text: lead });
  let pendingPart: string | undefined;
  for (let i = 1; i < parts.length; i += 2) {
    const label = clean(parts[i]);
    const text = clean(parts[i + 1] || "");
    if (!text) continue;
    if (/^word(\s*\/\s*phrase)?$/i.test(label)) parsed.word = parsed.word || text;
    else if (/^(pronunciation|phonetic)s?$/i.test(label)) parsed.pronunciation = text;
    else if (/^examples?$/i.test(label)) parsed.examples.push(...text.split(" / ").map(clean).filter(Boolean));
    else if (/^part of speech$/i.test(label)) pendingPart = text.toLowerCase();
    else if (/^(means|meaning|definition)s?$/i.test(label)) { parsed.senses.push({ partOfSpeech: pendingPart, text }); pendingPart = undefined; }
    else if (PARTS_OF_SPEECH.test(label)) parsed.senses.push({ partOfSpeech: label.replace(/\s+\d+$/, "").toLowerCase(), text });
    else parsed.notes.push({ label, text });
  }
  return parsed;
}

export const normalizeWord = (word: string) => word.trim().replace(/\s+/g, " ").toLowerCase();

/** The saved entry for a word, ignoring capitals and extra spaces. */
export function findSavedWord(words: SavedWord[], word: string): SavedWord | undefined {
  const key = normalizeWord(word);
  return key ? words.find((w) => normalizeWord(w.word) === key) : undefined;
}
