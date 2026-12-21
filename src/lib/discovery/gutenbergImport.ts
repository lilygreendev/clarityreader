/**
 * Turns Project Gutenberg's weekly catalog spreadsheet (pg_catalog.csv) into the
 * search index behind "Find a book". Metadata only: no book text, covers, HTML
 * or file addresses are read or written. Used by scripts/import-gutenberg-catalog.ts.
 */
import { RECORD_SHARD_SIZE, deltaEncode, indexWords, recordShard, wordShard } from './normalize';

export const EXPECTED_HEADERS = ['Text#', 'Type', 'Issued', 'Title', 'Language', 'Authors', 'Subjects', 'LoCC', 'Bookshelves'];
const KNOWN_TYPES = new Set(['Text', 'Sound', 'Dataset', 'Image', 'MovingImage', 'Collection', 'StillImage', '']);

export class ImportError extends Error {}

export interface CsvRow { fields: string[]; line: number; problem?: string }

/** RFC 4180 reader: quoted fields may hold commas, line breaks and doubled quotes. */
export function parseCsv(input: string): CsvRow[] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: CsvRow[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;      // inside a quoted field
  let wasQuoted = false;   // current field started with a quote and has closed
  let problem: string | undefined;
  let line = 1;
  let rowLine = 1;
  const endRow = () => {
    fields.push(field);
    if (fields.length > 1 || fields[0] !== '') rows.push({ fields, line: rowLine, problem });
    fields = []; field = ''; wasQuoted = false; problem = undefined; rowLine = line;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; wasQuoted = true; }
      } else {
        if (c === '\n') line++;
        field += c;
      }
      continue;
    }
    if (c === ',') { fields.push(field); field = ''; wasQuoted = false; continue; }
    if (c === '\r' && text[i + 1] === '\n') continue;
    if (c === '\n' || c === '\r') { line++; endRow(); continue; }
    if (c === '"') {
      if (field === '' && !wasQuoted) { quoted = true; continue; }
      problem = 'stray quote';
    } else if (wasQuoted) {
      problem = 'text after closing quote';
    }
    field += c;
  }
  if (quoted) throw new ImportError(`A quoted field that starts on line ${rowLine} never closes. The file looks cut off or damaged.`);
  if (field !== '' || fields.length) endRow();
  return rows;
}

export interface GutenbergRecord {
  id: number;
  title: string;
  subtitle: string;
  authors: string;
  translator: string;
  /** Space-separated language codes as given by the provider. */
  languages: string;
  /** Year the record was added to Project Gutenberg, not the year of first publication. 0 when missing. */
  addedYear: number;
}

const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** "Austen, Jane, 1775-1817" becomes "Jane Austen". */
export function personName(raw: string): string {
  let parts = clean(raw.replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '')).split(',').map(p => p.trim()).filter(Boolean);
  while (parts.length > 1 && /\d|\bcentury\b|\bactive\b|\bBCE?\b/i.test(parts[parts.length - 1])) parts = parts.slice(0, -1);
  if (parts.length === 2) return `${parts[1]} ${parts[0]}`;
  if (parts.length > 2) return `${parts[1]} ${parts[0]} (${parts.slice(2).join(', ')})`;
  return parts[0] ?? '';
}

export function splitPeople(field: string): { authors: string; translator: string } {
  const authors: string[] = [];
  const translators: string[] = [];
  for (const entry of field.split(';')) {
    const name = personName(entry);
    if (!name) continue;
    const role = entry.match(/\[([^\]]+)\]/)?.[1]?.trim().toLowerCase();
    if (!role) authors.push(name);
    else if (role === 'translator') translators.push(name);
  }
  return { authors: clip(authors.join(', '), 160), translator: clip(translators.join(', '), 120) };
}

export interface ImportStats {
  dataRows: number;
  kept: number;
  rejected: number;
  rejectedExamples: string[];
  skippedNotText: number;
  skippedRemoved: number;
}

export interface ImportOptions {
  removedIds?: Set<number>;
  /** Share of data rows that may be malformed before the whole file is refused. */
  maxRejectedShare?: number;
  minRecords?: number;
  /** Record count of the index now in place; a file with under half as many is refused. */
  previousCount?: number;
}

export function readCatalog(csv: string, options: ImportOptions = {}): { records: GutenbergRecord[]; stats: ImportStats } {
  const { removedIds = new Set<number>(), maxRejectedShare = 0.01, minRecords = 1000, previousCount = 0 } = options;
  const rows = parseCsv(csv);
  if (!rows.length) throw new ImportError('The file is empty.');
  const header = rows[0].fields.map(h => h.trim());
  if (rows[0].problem || header.length !== EXPECTED_HEADERS.length || header.some((h, i) => h !== EXPECTED_HEADERS[i])) {
    throw new ImportError(`Unexpected column headings. Expected "${EXPECTED_HEADERS.join(',')}" but found "${header.join(',').slice(0, 200)}".`);
  }
  const stats: ImportStats = { dataRows: rows.length - 1, kept: 0, rejected: 0, rejectedExamples: [], skippedNotText: 0, skippedRemoved: 0 };
  const seen = new Set<number>();
  const records: GutenbergRecord[] = [];
  const reject = (row: CsvRow, why: string) => {
    stats.rejected++;
    if (stats.rejectedExamples.length < 10) stats.rejectedExamples.push(`line ${row.line}: ${why}`);
  };
  for (const row of rows.slice(1)) {
    if (row.problem) { reject(row, row.problem); continue; }
    if (row.fields.length !== EXPECTED_HEADERS.length) { reject(row, `${row.fields.length} fields instead of ${EXPECTED_HEADERS.length}`); continue; }
    const [idRaw, type, issued, titleRaw, languageRaw, peopleRaw] = row.fields.map(f => f.trim());
    if (!/^[1-9]\d{0,6}$/.test(idRaw)) { reject(row, 'eBook number is not a whole number'); continue; }
    const id = Number(idRaw);
    if (!KNOWN_TYPES.has(type)) { reject(row, `unknown type "${type.slice(0, 30)}"`); continue; }
    if (issued && !/^\d{4}-\d{2}-\d{2}$/.test(issued)) { reject(row, 'date is not YYYY-MM-DD'); continue; }
    if (seen.has(id)) { reject(row, `eBook number ${id} appears twice`); continue; }
    seen.add(id);
    if (type !== 'Text') { stats.skippedNotText++; continue; }
    const titleLines = titleRaw.split(/\r?\n|\r/).map(clean).filter(Boolean);
    if (!titleLines.length) { reject(row, 'no title'); continue; }
    const languages = languageRaw.split(';').map(l => l.trim().toLowerCase()).filter(Boolean);
    if (!languages.length || languages.some(l => !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(l))) { reject(row, 'language code not recognised'); continue; }
    if (removedIds.has(id)) { stats.skippedRemoved++; continue; }
    records.push({
      id,
      title: clip(titleLines[0], 200),
      subtitle: clip(titleLines.slice(1).join(' '), 120),
      ...splitPeople(peopleRaw),
      languages: languages.join(' '),
      addedYear: issued ? Number(issued.slice(0, 4)) : 0,
    });
  }
  stats.kept = records.length;
  if (stats.dataRows > 0 && stats.rejected / stats.dataRows > maxRejectedShare) {
    throw new ImportError(`${stats.rejected} of ${stats.dataRows} rows are malformed, more than the ${(maxRejectedShare * 100).toFixed(1)}% allowed. First problems: ${stats.rejectedExamples.join('; ')}`);
  }
  if (records.length < minRecords) throw new ImportError(`Only ${records.length} usable records; at least ${minRecords} are expected.`);
  if (previousCount && records.length < previousCount / 2) {
    throw new ImportError(`Only ${records.length} usable records, under half of the ${previousCount} in the index now in place. The file looks incomplete.`);
  }
  records.sort((a, b) => a.id - b.id);
  return { records, stats };
}

export type RecordTuple = [number, string, string, string, string, string, number];

export interface IndexMeta {
  provider: 'Project Gutenberg';
  format: 1;
  importedAt: string;
  sourceSha256: string;
  records: number;
  rejectedRows: number;
  skippedNotText: number;
  skippedRemoved: number;
  recordShardSize: number;
  wordShards: string[];
  languages: Record<string, number>;
}

/** Every file of the index, by path relative to the index folder. */
export function buildIndexFiles(records: GutenbergRecord[], stats: ImportStats, importedAt: string, sourceSha256: string): Map<string, string> {
  const files = new Map<string, string>();
  const recordShards = new Map<number, RecordTuple[]>();
  const words = new Map<string, Map<string, number[]>>();
  const languages = new Map<string, number[]>();
  for (const r of records) {
    const shard = recordShard(r.id);
    if (!recordShards.has(shard)) recordShards.set(shard, []);
    recordShards.get(shard)!.push([r.id, r.title, r.subtitle, r.authors, r.translator, r.languages, r.addedYear]);
    for (const word of indexWords(`${r.title} ${r.authors} ${r.translator}`)) {
      const key = wordShard(word);
      if (!words.has(key)) words.set(key, new Map());
      const list = words.get(key)!;
      if (!list.has(word)) list.set(word, []);
      list.get(word)!.push(r.id);
    }
    for (const code of r.languages.split(' ')) {
      if (!languages.has(code)) languages.set(code, []);
      languages.get(code)!.push(r.id);
    }
  }
  for (const [shard, list] of recordShards) files.set(`r/${shard}.json`, JSON.stringify(list));
  for (const [key, list] of words) {
    const out: Record<string, number[]> = {};
    for (const word of [...list.keys()].sort()) out[word] = deltaEncode(list.get(word)!);
    files.set(`w/${key}.json`, JSON.stringify(out));
  }
  const languageCounts: Record<string, number> = {};
  for (const [code, ids] of [...languages].sort((a, b) => b[1].length - a[1].length)) {
    languageCounts[code] = ids.length;
    files.set(`l/${code}.json`, JSON.stringify(deltaEncode(ids)));
  }
  const meta: IndexMeta = {
    provider: 'Project Gutenberg', format: 1, importedAt, sourceSha256,
    records: records.length, rejectedRows: stats.rejected, skippedNotText: stats.skippedNotText, skippedRemoved: stats.skippedRemoved,
    recordShardSize: RECORD_SHARD_SIZE, wordShards: [...words.keys()].sort(), languages: languageCounts,
  };
  files.set('meta.json', JSON.stringify(meta));
  return files;
}
