/** Shared by the catalog importer and the book finder, so both split and compare words the same way. */

export const fold = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Too common to be worth an index entry. A search made only of these finds nothing in the large index. */
export const STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'to']);

/** Index words of a title or name: folded, at least two characters, no stopwords, no repeats. */
export function indexWords(text: string): string[] {
  return [...new Set(fold(text).split(' ').filter(w => [...w].length >= 2 && !STOPWORDS.has(w)))];
}

/** File name of the word list that holds `word`. Latin prefixes get their own file; everything else shares 64 buckets. */
export function wordShard(word: string): string {
  const prefix = [...word].slice(0, 2).join('');
  if (/^[a-z0-9]{2}$/.test(prefix)) return prefix;
  let h = 0;
  for (const c of prefix) h = (h * 31 + (c.codePointAt(0) ?? 0)) % 64;
  return `x${h}`;
}

export const RECORD_SHARD_SIZE = 200;
export const recordShard = (id: number) => Math.floor(id / RECORD_SHARD_SIZE);

export function deltaEncode(sorted: number[]): number[] {
  let last = 0;
  return sorted.map(n => { const d = n - last; last = n; return d; });
}
export function deltaDecode(deltas: number[]): number[] {
  let last = 0;
  return deltas.map(d => (last += d));
}

export function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(code);
    if (name && name !== code) return name;
  } catch { /* unknown tag */ }
  return code;
}
