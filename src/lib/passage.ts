import {
  CATALOG_RECORDS, EditionParagraph, EditionRecord, getEdition, loadEditionText,
} from '@/lib/catalog';

/**
 * Passage sharing and "Find my place".
 *
 * A passage link names an approved catalog edition and two paragraph IDs and
 * nothing else. It never carries text, notes, queries or anything from a
 * pasted, uploaded, imported or saved document: those have no edition ID, so
 * no link can be built for them.
 */

// ---------- Find my place ----------

export interface PlaceMatch {
  paragraphId: string;
  paragraphIndex: number;
  /** Offsets into the paragraph's original, untouched text. */
  start: number;
  end: number;
  /** Original text around the match, punctuation and line breaks intact. */
  before: string;
  match: string;
  after: string;
}

const DOUBLE_QUOTES = '\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB';
const SINGLE_QUOTES = '\u2018\u2019\u201A\u201B\u2032\u0060\u00B4';

/** Folded copy for matching only, with each folded character mapped back to its original index. */
export function foldForMatch(text: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (folded.length && folded[folded.length - 1] !== ' ') { folded += ' '; map.push(i); }
      continue;
    }
    const out = DOUBLE_QUOTES.includes(ch) ? '"' : SINGLE_QUOTES.includes(ch) ? "'" : ch.toLowerCase();
    for (const c of out) { folded += c; map.push(i); }
  }
  return { folded, map };
}

export const MIN_PLACE_QUERY = 3;
const SNIPPET_CONTEXT = 40;

/**
 * Every place the typed words occur, in reading order. Matching ignores case,
 * runs of whitespace and straight versus curly quotes; nothing else is
 * loosened, so an empty result means the words are not in this text.
 */
export function findPlace(paragraphs: EditionParagraph[], query: string): PlaceMatch[] {
  const needle = foldForMatch(query).folded.trim();
  if (needle.replace(/ /g, '').length < MIN_PLACE_QUERY) return [];
  const out: PlaceMatch[] = [];
  paragraphs.forEach((p, paragraphIndex) => {
    const { folded, map } = foldForMatch(p.text);
    let at = folded.indexOf(needle);
    while (at !== -1) {
      const start = map[at];
      const end = map[at + needle.length - 1] + 1;
      const from = Math.max(0, start - SNIPPET_CONTEXT);
      const to = Math.min(p.text.length, end + SNIPPET_CONTEXT);
      out.push({
        paragraphId: p.id, paragraphIndex, start, end,
        before: (from > 0 ? '…' : '') + p.text.slice(from, start),
        match: p.text.slice(start, end),
        after: p.text.slice(end, to) + (to < p.text.length ? '…' : ''),
      });
      at = folded.indexOf(needle, at + needle.length);
    }
  });
  return out;
}

// ---------- Passage links ----------

export const CANONICAL_ORIGIN = 'https://clarityreader.app';
const TRUSTED_ORIGINS = [
  CANONICAL_ORIGIN,
  'https://clarityreader.lovable.app',
];
const PREVIEW_ORIGIN = /^https:\/\/(id-preview--)?41a8007e-209e-4b7e-a666-92a54c8a9642\.(lovable\.app|lovableproject\.com)$/;

/** The origin a link may use: this project's own HTTPS hosts, else the canonical one. */
export function passageOrigin(current: string | null | undefined): string {
  if (!current) return CANONICAL_ORIGIN;
  return TRUSTED_ORIGINS.includes(current) || PREVIEW_ORIGIN.test(current) ? current : CANONICAL_ORIGIN;
}

const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

export type PassageProblem =
  | 'bad-edition'      // not an edition ID at all
  | 'unknown-edition'  // no such record
  | 'wrong-edition'    // same book, another revision
  | 'removed'          // record withdrawn
  | 'not-available'    // record exists but its text may not be shown here
  | 'bad-paragraph'    // paragraph ID missing from this edition
  | 'reversed';        // end before start

export type PassageResult =
  | {
      ok: true;
      edition: EditionRecord;
      paragraphs: EditionParagraph[];
      /** null when the link names an edition without a range. */
      range: { fromIndex: number; toIndex: number } | null;
      /** Path and query rebuilt from validated IDs only. */
      canonicalPath: string;
    }
  | { ok: false; problem: PassageProblem; edition?: EditionRecord; related?: EditionRecord };

const baseOf = (editionId: string) => editionId.replace(/-v\d+$/, '');

export function passagePath(editionId: string, from?: string, to?: string): string {
  const path = `/read/${editionId}`;
  return from ? `${path}?from=${from}&to=${to ?? from}` : path;
}

/**
 * Checks an edition ID and optional paragraph range against the catalog.
 * Anything else in the address (text, notes, extra parameters) is ignored and
 * left out of canonicalPath.
 */
export function resolvePassage(
  editionId: string | null | undefined,
  from: string | null | undefined,
  to: string | null | undefined,
  records: EditionRecord[] = CATALOG_RECORDS,
  texts?: Record<string, EditionParagraph[]>,
): PassageResult {
  if (!editionId || !ID.test(editionId)) return { ok: false, problem: 'bad-edition' };
  const raw = records.find(r => r.editionId === editionId);
  if (!raw) {
    const related = records.find(r => !r.withdrawn && baseOf(r.editionId) === baseOf(editionId)
      && loadEditionText(r.editionId, records, texts));
    return related ? { ok: false, problem: 'wrong-edition', related } : { ok: false, problem: 'unknown-edition' };
  }
  if (raw.withdrawn) return { ok: false, problem: 'removed' };
  const edition = getEdition(editionId, records)!;
  const paragraphs = loadEditionText(editionId, records, texts);
  if (!paragraphs) return { ok: false, problem: 'not-available', edition };

  if (!from && !to) return { ok: true, edition, paragraphs, range: null, canonicalPath: passagePath(editionId) };
  const end = to || from;
  if (!from || !ID.test(from) || !end || !ID.test(end)) return { ok: false, problem: 'bad-paragraph', edition };
  const fromIndex = paragraphs.findIndex(p => p.id === from);
  const toIndex = paragraphs.findIndex(p => p.id === end);
  if (fromIndex < 0 || toIndex < 0) return { ok: false, problem: 'bad-paragraph', edition };
  if (toIndex < fromIndex) return { ok: false, problem: 'reversed', edition };
  return { ok: true, edition, paragraphs, range: { fromIndex, toIndex }, canonicalPath: passagePath(editionId, from, end) };
}

/** True only for an edition whose text the catalog loader hands out. Private documents never qualify. */
export function canSharePassage(editionId: string | null | undefined, records?: EditionRecord[], texts?: Record<string, EditionParagraph[]>): boolean {
  const r = resolvePassage(editionId, null, null, records, texts);
  return r.ok;
}

/** The link to copy, or the reason none can be made. */
export function buildPassageLink(
  input: { editionId: string | null | undefined; from: string; to: string; origin?: string | null },
  records?: EditionRecord[],
  texts?: Record<string, EditionParagraph[]>,
): { ok: true; url: string } | { ok: false; problem: PassageProblem } {
  const r = resolvePassage(input.editionId, input.from, input.to, records, texts);
  if (r.ok === false) return { ok: false, problem: r.problem };
  if (!r.range) return { ok: false, problem: 'bad-paragraph' };
  return { ok: true, url: passageOrigin(input.origin) + r.canonicalPath };
}

export const PASSAGE_PROBLEM_TEXT: Record<PassageProblem, string> = {
  'bad-edition': 'This link does not name a book in a form Clarity understands.',
  'unknown-edition': 'This link points to a book that is not in Clarity’s list.',
  'wrong-edition': 'This link was made for a different edition. Paragraph numbers can differ between editions, so nothing has been opened.',
  'removed': 'This book has been removed from Clarity, so the passage can no longer be shown.',
  'not-available': 'Clarity may not show the text of this book, so the passage cannot be opened here.',
  'bad-paragraph': 'This link names a paragraph that this edition does not have.',
  'reversed': 'This link ends before it starts, so there is no passage to show.',
};

// ---------- Local resume ----------

const RESUME_KEY = 'clearread-book-place';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function readAll(store: Store): Record<string, string> {
  try {
    const v = JSON.parse(store.getItem(RESUME_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

/** The remembered paragraph ID for an edition, if it still exists there. Holds IDs only, on this device. */
export function readPlace(store: Store, editionId: string, paragraphs: EditionParagraph[]): string | null {
  const id = readAll(store)[editionId];
  return typeof id === 'string' && paragraphs.some(p => p.id === id) ? id : null;
}

export function savePlace(store: Store, editionId: string, paragraphId: string): void {
  if (!ID.test(editionId) || !ID.test(paragraphId)) return;
  try { store.setItem(RESUME_KEY, JSON.stringify({ ...readAll(store), [editionId]: paragraphId })); } catch { /* storage full or blocked */ }
}

export function forgetPlace(store: Store, editionId: string): void {
  const all = readAll(store);
  delete all[editionId];
  try {
    if (Object.keys(all).length) store.setItem(RESUME_KEY, JSON.stringify(all));
    else store.removeItem(RESUME_KEY);
  } catch { /* nothing to forget */ }
}

/** A shared link always wins over a remembered place. */
export function startingParagraph(linkFrom: string | null, remembered: string | null): { id: string | null; source: 'link' | 'resume' | 'start' } {
  if (linkFrom) return { id: linkFrom, source: 'link' };
  if (remembered) return { id: remembered, source: 'resume' };
  return { id: null, source: 'start' };
}

/** Keeps only the entries whose paragraph is still on screen (drops work for a document that was closed). */
export function keepForParagraphs<T>(byId: Record<string, T>, ids: string[]): Record<string, T> {
  const keep = new Set(ids);
  const out: Record<string, T> = {};
  for (const [id, v] of Object.entries(byId)) if (keep.has(id)) out[id] = v;
  return Object.keys(out).length === Object.keys(byId).length ? byId : out;
}
