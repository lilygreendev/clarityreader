import { TextChunk } from '@/types/reading';
import { detectComplexity, extractKeywords } from '@/utils/textProcessor';
import { fold } from '@/lib/discovery/normalize';

/**
 * Local, hand-maintained book catalog. Nothing here is fetched at runtime.
 *
 * Adding a record: fill in only what has been verified. Leave a field null
 * (or a permission out) when it has not been checked; the record then stays
 * "external only" and can never be opened, cached or shared from Clarity.
 * Removing a record: delete it from CATALOG (and its entry in EDITION_TEXT),
 * or set `withdrawn: true` to take it out of search and the text loader at once.
 */

export type Permission = 'allowed' | 'denied' | 'unknown';
export type PermissionName = 'display' | 'adaptation' | 'redistribution' | 'offlineStorage' | 'downloadableFormats';
export type EditionPermissions = Record<PermissionName, Permission>;

export interface EditionRecord {
  editionId: string;
  revision: number;
  title: string;
  author: string;
  /** BCP 47 tag */
  language: string;
  languageName: string;
  translator: string | null;
  provider: string;
  sourceUrl: string | null;
  /** Only ISBNs verified for this exact edition. */
  isbns: string[];
  rightsEvidence: string | null;
  geographicScope: string | null;
  /** ISO date of the rights review, or null when no review has happened. */
  reviewDate: string | null;
  permissions?: Partial<EditionPermissions>;
  /** Shown with the text whenever the edition is displayed. */
  notice?: string;
  withdrawn?: boolean;
}

export interface EditionParagraph { id: string; text: string }

const CATALOG: EditionRecord[] = [
  {
    editionId: 'empty-chair-en-v1',
    revision: 1,
    title: 'The Empty Chair',
    author: 'Clarity Reader demo',
    language: 'en',
    languageName: 'English',
    translator: null,
    provider: 'Clarity Reader (local sample)',
    sourceUrl: null,
    isbns: [],
    rightsEvidence: 'Text supplied by the project owner on 2026-12-21 as original demo fiction created with AI for this project.',
    geographicScope: null,
    reviewDate: null,
    permissions: {
      display: 'allowed',
      adaptation: 'allowed',
      offlineStorage: 'allowed',
    },
    notice: 'Original demo fiction created with AI for this project.',
  },
  {
    editionId: 'gutenberg-22440',
    revision: 1,
    title: 'The Gift of the Magi',
    author: 'O. Henry',
    language: 'en',
    languageName: 'English',
    translator: null,
    provider: 'Project Gutenberg',
    sourceUrl: 'https://www.gutenberg.org/ebooks/22440',
    isbns: [],
    rightsEvidence: null,
    geographicScope: null,
    reviewDate: null,
  },
  {
    editionId: 'standardebooks-jane-austen-pride-and-prejudice',
    revision: 1,
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    language: 'en',
    languageName: 'English',
    translator: null,
    provider: 'Standard Ebooks',
    sourceUrl: 'https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice',
    isbns: [],
    rightsEvidence: null,
    geographicScope: null,
    reviewDate: null,
  },
];

const EDITION_TEXT: Record<string, EditionParagraph[]> = {
  'empty-chair-en-v1': [
    { id: 'p1', text: 'Every Thursday, June took a picture of the chess club for the school paper. Every Thursday, the players dragged an empty chair into the front row.' },
    { id: 'p2', text: 'At first she cropped it out. By October, she was tired of fixing the same picture. “Who are you saving that seat for?” she asked.' },
    { id: 'p3', text: 'Sam pointed at the little clock on her camera. “Does that thing have a timer?”' },
    { id: 'p4', text: 'In November, the paper printed a photograph of the entire chess club. It was a little crooked. June liked it better that way.' },
  ],
};

/** Every record, withdrawn ones included, so a link to a removed book can say so. Carries no text. */
export const CATALOG_RECORDS: EditionRecord[] = CATALOG;

const PERMISSION_NAMES: PermissionName[] = ['display', 'adaptation', 'redistribution', 'offlineStorage', 'downloadableFormats'];

/** Missing permissions count as unknown; without rights evidence nothing is allowed. */
export function effectivePermissions(record: EditionRecord): EditionPermissions {
  const out = {} as EditionPermissions;
  for (const name of PERMISSION_NAMES) {
    const value = record.permissions?.[name];
    out[name] = !record.rightsEvidence ? (value === 'denied' ? 'denied' : 'unknown') : value ?? 'unknown';
  }
  return out;
}

export function editionAllows(record: EditionRecord, name: PermissionName): boolean {
  return !record.withdrawn && effectivePermissions(record)[name] === 'allowed';
}

export function listEditions(records: EditionRecord[] = CATALOG): EditionRecord[] {
  return records.filter(r => !r.withdrawn);
}

export function getEdition(editionId: string, records: EditionRecord[] = CATALOG): EditionRecord | null {
  return listEditions(records).find(r => r.editionId === editionId) ?? null;
}

/**
 * The only way text leaves the catalog. Returns null for unknown, withdrawn or
 * external-only records, even if text for them were present by mistake.
 */
export function loadEditionText(
  editionId: string,
  records: EditionRecord[] = CATALOG,
  texts: Record<string, EditionParagraph[]> = EDITION_TEXT,
): EditionParagraph[] | null {
  const record = getEdition(editionId, records);
  if (!record || !editionAllows(record, 'display')) return null;
  const paragraphs = texts[editionId];
  return paragraphs?.length ? paragraphs : null;
}

export function canReadInClarity(record: EditionRecord): boolean {
  return loadEditionText(record.editionId, [record]) !== null;
}

/** Reader paragraphs with fixed IDs: "<edition ID>-<paragraph ID>". */
export function editionChunks(editionId: string): TextChunk[] | null {
  const paragraphs = loadEditionText(editionId);
  if (!paragraphs) return null;
  return paragraphs.map(p => ({
    id: `${editionId}-${p.id}`,
    content: p.text,
    isComplex: detectComplexity(p.text),
    keywords: extractKeywords(p.text),
  }));
}


/** An ISBN-10 or ISBN-13 with hyphens and spaces removed, or null. */
export function asIsbn(query: string): string | null {
  const compact = query.replace(/[\s-]/g, '').toUpperCase();
  return /^(\d{9}[\dX]|\d{13})$/.test(compact) ? compact : null;
}

export function catalogLanguages(records: EditionRecord[] = CATALOG): { code: string; name: string }[] {
  const seen = new Map<string, string>();
  listEditions(records).forEach(r => seen.set(r.language, r.languageName));
  return [...seen].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Title or author words in any order, or an exact ISBN. language "all" disables the filter. */
export function searchCatalog(query: string, language = 'all', records: EditionRecord[] = CATALOG): EditionRecord[] {
  const pool = listEditions(records).filter(r => language === 'all' || r.language === language);
  const isbn = asIsbn(query);
  if (isbn) return pool.filter(r => r.isbns.some(i => i.replace(/[\s-]/g, '').toUpperCase() === isbn));
  const words = fold(query).split(' ').filter(Boolean);
  if (!words.length) return pool;
  return pool.filter(r => {
    const hay = ` ${fold(`${r.title} ${r.author} ${r.translator ?? ''}`)}`;
    return words.every(w => hay.includes(` ${w}`));
  });
}

/**
 * A search box entry that is safe to hand to another site as a title search.
 * Passages, file names, links and addresses return null and are never sent.
 */
export function safeOutboundQuery(query: string): string | null {
  const q = query.trim();
  if (!q || q.length > 100 || /[\r\n\t]/.test(q)) return null;
  if (q.split(/\s+/).length > 12) return null;
  if (/[\\/@]|:\/\/|\bwww\./i.test(q)) return null;
  if (/\.[a-z0-9]{2,5}$/i.test(q) || /\S\.(pdf|docx?|txt|epub|rtf|odt|html?|mobi|azw3?|com|org|net|io|app)\b/i.test(q)) return null;
  return q;
}

export const BOOKSHARE_URL = 'https://www.bookshare.org/parents-and-students';

export function worldCatUrl(query: string | null): string {
  const safe = query ? safeOutboundQuery(query) : null;
  return safe ? `https://search.worldcat.org/search?q=${encodeURIComponent(safe)}` : 'https://search.worldcat.org/';
}

export function openLibraryUrl(query: string | null): string {
  const safe = query ? safeOutboundQuery(query) : null;
  return safe ? `https://openlibrary.org/search?q=${encodeURIComponent(safe)}` : 'https://openlibrary.org/';
}

/** A general web search for the typed title only. Nothing is added to the words the reader typed. */
export function webSearchUrl(query: string | null): string | null {
  const safe = query ? safeOutboundQuery(query) : null;
  return safe ? `https://duckduckgo.com/?q=${encodeURIComponent(safe)}` : null;
}
