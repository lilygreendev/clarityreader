import { describe, test, expect } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canReadInClarity, editionChunks, getEdition, loadEditionText } from '../catalog';
import { GUTENBERG_DISCOVERY_ENABLED } from './sources';
import { EXPECTED_HEADERS, ImportError, buildIndexFiles, parseCsv, personName, readCatalog } from './gutenbergImport';
import { DiscoveryError, IndexLoader, hiddenGutenbergIds, searchGutenberg } from './gutenbergIndex';

const HEAD = EXPECTED_HEADERS.join(',');
const CSV = `${HEAD}
1342,Text,1998-06-01,Pride and Prejudice,en,"Austen, Jane, 1775-1817",Courtship -- Fiction,PR,Best Books
42671,Text,2013-05-09,Pride and Prejudice,en,"Austen, Jane, 1775-1817",,PR,
2413,Text,2006-02-26,Madame Bovary,en,"Flaubert, Gustave, 1821-1880; Aveling, Eleanor Marx, 1855-1898 [Translator]",,PQ,
14155,Text,2004-11-26,Madame Bovary,fr,"Flaubert, Gustave, 1821-1880",,PQ,
2,Text,1972-12-01,"The United States Bill of Rights
The Ten Original Amendments, ""as ratified""",en,United States,,JK,
22440,Sound,2007-08-01,The Gift of the Magi,en,"Henry, O., 1862-1910",,PS,
7370,Text,2005-01-01,Second Treatise of Government,en,"Locke, John, 1632-1704; Macpherson, C. B. [Editor]",,JC,
`;
const opts = { minRecords: 1 };

function memoryIndex(csv = CSV, removed = new Set<number>()): IndexLoader {
  const { records, stats } = readCatalog(csv, { ...opts, removedIds: removed });
  const files = buildIndexFiles(records, stats, '2026-12-21', 'abcdef0123456789');
  return async path => {
    const body = files.get(path);
    if (!body) throw new Error(`missing ${path}`);
    return JSON.parse(body);
  };
}

describe('catalog file reader', () => {
  test('quoted fields keep commas, line breaks and doubled quotes', () => {
    const rows = parseCsv('a,b\n"x, y","line one\nline ""two"""\r\nplain,last');
    expect(rows.map(r => r.fields)).toEqual([['a', 'b'], ['x, y', 'line one\nline "two"'], ['plain', 'last']]);
    expect(rows.every(r => !r.problem)).toBe(true);
  });
  test('a stray quote marks only its own row; an unclosed quote refuses the file', () => {
    const rows = parseCsv('a,b\nbad "quote,2\ngood,3');
    expect(rows[1].problem).toBe('stray quote');
    expect(rows[2].problem).toBeUndefined();
    expect(() => parseCsv('a,b\n1,"never closed\n2,x')).toThrow(ImportError);
  });
  test('the real column headings are required', () => {
    expect(() => readCatalog(CSV.replace('Text#', 'ID'), opts)).toThrow(/Unexpected column headings/);
    expect(() => readCatalog(CSV.replace(',Bookshelves', ''), opts)).toThrow(/Unexpected column headings/);
  });
  test('provider numbers, translator and language are kept; audio is not listed as a book', () => {
    const { records, stats } = readCatalog(CSV, opts);
    expect(records.map(r => r.id)).toEqual([2, 1342, 2413, 7370, 14155, 42671]);
    expect(stats).toMatchObject({ dataRows: 7, kept: 6, rejected: 0, skippedNotText: 1 });
    const bovary = records.find(r => r.id === 2413)!;
    expect(bovary).toMatchObject({ authors: 'Gustave Flaubert', translator: 'Eleanor Marx Aveling', languages: 'en', addedYear: 2006 });
    expect(records.find(r => r.id === 7370)!.authors).toBe('John Locke');
    expect(records.find(r => r.id === 2)).toMatchObject({ title: 'The United States Bill of Rights', subtitle: 'The Ten Original Amendments, "as ratified"' });
    expect(personName('Urquhart, Thomas, Sir, 1611-1660')).toBe('Thomas Urquhart (Sir)');
  });
  test('malformed rows are rejected with a count, and too many refuse the whole file', () => {
    const bad = `${CSV}abc,Text,2001-01-01,No number,en,Someone,,,\n9001,Text,2001-01-01,Too few fields,en\n9002,Text,01/02/2001,Bad date,en,Someone,,,\n1342,Text,1998-06-01,Repeated number,en,Someone,,,\n9003,Text,2001-01-01,,en,Someone,,,\n`;
    const { records, stats } = readCatalog(bad, { ...opts, maxRejectedShare: 0.5 });
    expect(stats.rejected).toBe(5);
    expect(stats.rejectedExamples).toHaveLength(5);
    expect(records).toHaveLength(6);
    expect(() => readCatalog(bad, opts)).toThrow(/5 of 12 rows are malformed/);
  });
  test('a file far smaller than the index in place is refused', () => {
    expect(() => readCatalog(CSV, { ...opts, previousCount: 1000 })).toThrow(/under half/);
  });
});

describe('other sources search', () => {
  test('a known classic is found by title and author words, linking to its exact eBook page', async () => {
    const found = await searchGutenberg('austen pride', { loader: memoryIndex(), hidden: new Set() });
    expect(found.total).toBe(2);
    expect(found.records[0]).toMatchObject({ providerId: 1342, url: 'https://www.gutenberg.org/ebooks/1342', provider: 'Project Gutenberg' });
    expect(found.importedAt).toBe('2026-12-21');
  });
  test('editions with the same title stay separate records', async () => {
    const found = await searchGutenberg('Pride and Prejudice', { loader: memoryIndex(), hidden: new Set() });
    expect(found.records.map(r => r.providerId)).toEqual([1342, 42671]);
  });
  test('two translations keep their own language and translator, and the language filter separates them', async () => {
    const loader = memoryIndex();
    const all = await searchGutenberg('madame bovary', { loader, hidden: new Set() });
    expect(all.records.map(r => [r.providerId, r.languages.join(), r.translator])).toEqual([[2413, 'en', 'Eleanor Marx Aveling'], [14155, 'fr', null]]);
    const french = await searchGutenberg('madame bovary', { loader, hidden: new Set(), language: 'fr' });
    expect(french.records.map(r => r.providerId)).toEqual([14155]);
    expect((await searchGutenberg('bovary', { loader, hidden: new Set(), language: 'de' })).total).toBe(0);
  });
  test('accents, case and an unfinished last word still match; an ISBN or a missing title finds nothing', async () => {
    const loader = memoryIndex();
    expect((await searchGutenberg('MADAME bov', { loader, hidden: new Set() })).total).toBe(2);
    expect((await searchGutenberg('9780000000002', { loader, hidden: new Set() })).total).toBe(0);
    expect((await searchGutenberg('a book published last year', { loader, hidden: new Set() })).total).toBe(0);
    expect((await searchGutenberg('the of', { loader, hidden: new Set() })).total).toBe(0);
  });
  test('a discovery record carries no permission, rights or text field', async () => {
    const [record] = (await searchGutenberg('austen', { loader: memoryIndex(), hidden: new Set() })).records;
    expect(Object.keys(record).sort()).toEqual(['addedYear', 'authors', 'languages', 'provider', 'providerId', 'subtitle', 'title', 'translator', 'url']);
  });
  test('imported numbers never become readable editions', () => {
    for (const id of ['gutenberg-1342', 'gutenberg-2413', '1342']) {
      expect(getEdition(id)).toBeNull();
      expect(loadEditionText(id)).toBeNull();
      expect(editionChunks(id)).toBeNull();
    }
    expect(canReadInClarity(getEdition('gutenberg-22440')!)).toBe(false);
  });
  test('a manual removal survives a refresh, both in the new index and against an old one', async () => {
    const removed = new Set([1342]);
    expect((await searchGutenberg('pride', { loader: memoryIndex(CSV, removed), hidden: new Set() })).records.map(r => r.providerId)).toEqual([42671]);
    // index built before the removal was recorded
    expect((await searchGutenberg('pride', { loader: memoryIndex(), hidden: hiddenGutenbergIds([], removed) })).records.map(r => r.providerId)).toEqual([42671]);
  });
  test('the reviewed list wins only on the exact eBook number, never on a similar title', async () => {
    const reviewed = [{ ...getEdition('gutenberg-22440')!, editionId: 'gutenberg-2413', title: 'Something Else' }];
    const hidden = hiddenGutenbergIds(reviewed, new Set());
    expect([...hidden]).toEqual([2413]);
    expect((await searchGutenberg('madame bovary', { loader: memoryIndex(), hidden })).records.map(r => r.providerId)).toEqual([14155]);
    const sameTitle = [{ ...getEdition('gutenberg-22440')!, editionId: 'other-madame-bovary', title: 'Madame Bovary' }];
    expect((await searchGutenberg('madame bovary', { loader: memoryIndex(), hidden: hiddenGutenbergIds(sameTitle, new Set()) })).total).toBe(2);
    expect(hiddenGutenbergIds().has(22440)).toBe(true);
  });
  test('an index that cannot be loaded reports a problem instead of results', async () => {
    await expect(searchGutenberg('pride', { loader: async () => { throw new Error('offline'); } })).rejects.toBeInstanceOf(DiscoveryError);
  });
  test('the new source is switched on, and only ever adds outbound links', () => {
    expect(GUTENBERG_DISCOVERY_ENABLED).toBe(true);
  });
});

describe('import command', () => {
  const snapshot = (dir: string) => readdirSync(dir, { recursive: true }).map(String).sort()
    .map(f => { try { return `${f}:${readFileSync(join(dir, f), 'utf8')}`; } catch { return f; } }).join('\n');
  const run = (csv: string, out: string, extra: string[] = []) => {
    const file = join(mkdtempSync(join(tmpdir(), 'pgcsv-')), 'pg_catalog.csv');
    writeFileSync(file, csv);
    return spawnSync('bun', ['scripts/import-gutenberg-catalog.ts', file, '--out', out, '--date', '2026-12-21', ...extra], { encoding: 'utf8' });
  };
  const many = HEAD + '\n' + Array.from({ length: 1200 }, (_, i) => `${i + 1},Text,2001-01-01,Synthetic Title ${i + 1},en,"Writer, Test",,,`).join('\n') + '\n';

  test('a good file writes an index with its date; a malformed one leaves the last good index untouched', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'pgidx-')), 'gutenberg');
    const first = run(many, out);
    expect(first.status).toBe(0);
    expect(first.stdout).toContain('Imported 1200 records dated 2026-12-21');
    expect(JSON.parse(readFileSync(join(out, 'meta.json'), 'utf8'))).toMatchObject({ records: 1200, importedAt: '2026-12-21', rejectedRows: 0 });
    const before = snapshot(out);

    for (const broken of [many.replace('Text#', 'Number'), many.slice(0, 2000) + '"cut off', many.replace(/,Text,2001/g, ',Text,x2001'), HEAD + '\n1,Text,2001-01-01,Tiny,en,A,,,\n']) {
      const res = run(broken, out);
      expect(res.status).toBe(1);
      expect(res.stderr).toContain('The index already in place was not changed.');
      expect(snapshot(out)).toBe(before);
    }
    expect(readdirSync(join(out, '..'))).toEqual(['gutenberg']);
  });
  test('a web address is refused: the command only reads a local file', () => {
    const res = spawnSync('bun', ['scripts/import-gutenberg-catalog.ts', 'https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv', '--out', join(tmpdir(), 'never')], { encoding: 'utf8' });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('reads a local file only');
  });
});
