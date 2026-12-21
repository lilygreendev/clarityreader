/**
 * Discovery records from the imported Project Gutenberg catalog list.
 *
 * A discovery record is a pointer to another site and nothing else. It has no
 * permissions, no rights fields and no text, and it never enters the reviewed
 * catalog in src/lib/catalog.ts, which stays the only source of readable text.
 * Searching reads small static index files from this app's own address; the
 * words typed are matched on the device and are not sent anywhere.
 */
import { CATALOG_RECORDS } from '@/lib/catalog';
import type { IndexMeta, RecordTuple } from './gutenbergImport';
import { STOPWORDS, deltaDecode, fold, recordShard, wordShard } from './normalize';
import { removedGutenbergIds } from './removedRecords';

export interface DiscoveryRecord {
  provider: 'Project Gutenberg';
  providerId: number;
  title: string;
  subtitle: string;
  authors: string;
  translator: string | null;
  languages: string[];
  /** Year the record joined the provider's catalog. Not the year of first publication. */
  addedYear: number | null;
  /** Always the provider's landing page for this exact eBook number. */
  url: string;
}

export type DiscoveryProblem = 'offline' | 'unavailable';
export class DiscoveryError extends Error {
  constructor(public problem: DiscoveryProblem) { super(problem); }
}

export const gutenbergUrl = (id: number) => `https://www.gutenberg.org/ebooks/${id}`;

export type IndexLoader = (path: string, signal?: AbortSignal) => Promise<unknown>;

const BASE = '/book-index/gutenberg';
export const DISCOVERY_TIMEOUT_MS = 10000;
let stamp = '';

const fetchLoader: IndexLoader = async (path, signal) => {
  const res = await fetch(`${BASE}/${path}${path === 'meta.json' ? '' : `?v=${stamp}`}`, {
    signal, credentials: 'omit', cache: path === 'meta.json' ? 'no-cache' : 'default',
  });
  if (!res.ok) throw new Error(`index ${res.status}`);
  if (!(res.headers.get('content-type') ?? '').includes('json')) throw new Error('index missing');
  return res.json();
};

const cache = new Map<string, Promise<unknown>>();
function cached(loader: IndexLoader, path: string, signal?: AbortSignal): Promise<unknown> {
  if (loader !== fetchLoader) return loader(path, signal);
  if (!cache.has(path)) {
    const p = loader(path, signal);
    cache.set(path, p);
    p.catch(() => cache.delete(path));
  }
  return cache.get(path)!;
}

export async function loadDiscoveryMeta(loader: IndexLoader = fetchLoader, signal?: AbortSignal): Promise<IndexMeta> {
  const meta = await cached(loader, 'meta.json', signal) as IndexMeta;
  if (!meta || meta.format !== 1 || !Array.isArray(meta.wordShards)) throw new Error('index format');
  stamp = `${meta.importedAt}-${meta.sourceSha256.slice(0, 8)}`;
  return meta;
}

/** eBook numbers that must not appear: manual removals, and anything the reviewed list already covers under the same exact ID. */
export function hiddenGutenbergIds(reviewed = CATALOG_RECORDS, removed = removedGutenbergIds()): Set<number> {
  const hidden = new Set(removed);
  for (const r of reviewed) {
    const m = /^gutenberg-(\d+)$/.exec(r.editionId);
    if (m) hidden.add(Number(m[1]));
  }
  return hidden;
}

export interface DiscoverySearch { total: number; records: DiscoveryRecord[]; importedAt: string }

export interface DiscoveryOptions {
  language?: string;
  offset?: number;
  limit?: number;
  loader?: IndexLoader;
  hidden?: Set<number>;
  timeoutMs?: number;
}

const toRecord = (t: RecordTuple): DiscoveryRecord => ({
  provider: 'Project Gutenberg', providerId: t[0], title: t[1], subtitle: t[2], authors: t[3],
  translator: t[4] || null, languages: t[5].split(' ').filter(Boolean), addedYear: t[6] || null, url: gutenbergUrl(t[0]),
});

/** Whole words of a title, author or translator, in any order; the last word may be unfinished. */
export async function searchGutenberg(query: string, options: DiscoveryOptions = {}): Promise<DiscoverySearch> {
  const { language = 'all', offset = 0, limit = 20, loader = fetchLoader, hidden = hiddenGutenbergIds(), timeoutMs = DISCOVERY_TIMEOUT_MS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const meta = await loadDiscoveryMeta(loader, controller.signal);
    const empty = { total: 0, records: [], importedAt: meta.importedAt };
    const words = [...new Set(fold(query).split(' ').filter(w => [...w].length >= 2 && !STOPWORDS.has(w)))].slice(0, 8);
    if (!words.length) return empty;
    const lists = await Promise.all(words.map(async word => {
      const key = wordShard(word);
      if (!meta.wordShards.includes(key)) return new Set<number>();
      const shard = await cached(loader, `w/${key}.json`, controller.signal) as Record<string, number[]>;
      const ids = new Set<number>();
      for (const [entry, deltas] of Object.entries(shard)) {
        if (entry.startsWith(word)) deltaDecode(deltas).forEach(id => ids.add(id));
      }
      return ids;
    }));
    if (language !== 'all') {
      if (!meta.languages[language]) return empty;
      lists.push(new Set(deltaDecode(await cached(loader, `l/${language}.json`, controller.signal) as number[])));
    }
    lists.sort((a, b) => a.size - b.size);
    const ids = [...lists[0]].filter(id => !hidden.has(id) && lists.every(l => l.has(id))).sort((a, b) => a - b);
    const page = ids.slice(offset, offset + limit);
    const shards = new Map<number, RecordTuple[]>();
    await Promise.all([...new Set(page.map(recordShard))].map(async n => {
      shards.set(n, await cached(loader, `r/${n}.json`, controller.signal) as RecordTuple[]);
    }));
    const records = page
      .map(id => shards.get(recordShard(id))?.find(t => t[0] === id))
      .filter((t): t is RecordTuple => Boolean(t))
      .map(toRecord);
    return { total: ids.length, records, importedAt: meta.importedAt };
  } catch (e) {
    if (e instanceof DiscoveryError) throw e;
    throw new DiscoveryError(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'unavailable');
  } finally {
    clearTimeout(timer);
  }
}

export const DISCOVERY_PROBLEM_TEXT: Record<DiscoveryProblem, string> = {
  offline: 'Other sources cannot be searched while you are offline. The list kept in this app still works.',
  unavailable: 'The list of other sources could not be loaded. Try again in a moment.',
};
