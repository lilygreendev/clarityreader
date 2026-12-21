/**
 * Refreshes the Project Gutenberg metadata index behind "Find a book" from a
 * catalog file the operator has already downloaded. It never goes online.
 *
 *   1. Download https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv by hand
 *      (the weekly file linked under XML/RDF/CSV on gutenberg.org/ebooks/offline_catalogs.html).
 *   2. bun scripts/import-gutenberg-catalog.ts /path/to/pg_catalog.csv
 *
 * Options: --out <folder> (default public/book-index/gutenberg), --max-rejected <share, default 0.01>,
 * --date <YYYY-MM-DD> (default today). If anything is wrong with the file the
 * index already in place is left exactly as it was and the command exits with 1.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ImportError, buildIndexFiles, readCatalog } from '../src/lib/discovery/gutenbergImport';
import { removedGutenbergIds } from '../src/lib/discovery/removedRecords';

const args = process.argv.slice(2);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const out = resolve(option('--out') ?? 'public/book-index/gutenberg');
const maxRejectedShare = Number(option('--max-rejected') ?? '0.01');
const importedAt = option('--date') ?? new Date().toISOString().slice(0, 10);
const source = args[0];

function fail(message: string): never {
  console.error(`Import refused: ${message}`);
  console.error(existsSync(join(out, 'meta.json')) ? 'The index already in place was not changed.' : 'No index was written.');
  process.exit(1);
}

if (!source) fail('Give the path of a downloaded pg_catalog.csv.');
if (/^[a-z]+:\/\//i.test(source)) fail('This command reads a local file only. Download the catalog first.');
if (!existsSync(source)) fail(`No file at ${source}.`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(importedAt)) fail('--date must be YYYY-MM-DD.');

const started = performance.now();
const temp = `${out}.tmp-${process.pid}`;
const previous = `${out}.previous`;
try {
  const bytes = readFileSync(source);
  let csv: string;
  try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { throw new ImportError('The file is not valid UTF-8 text.'); }
  const previousCount = existsSync(join(out, 'meta.json')) ? Number(JSON.parse(readFileSync(join(out, 'meta.json'), 'utf8')).records) || 0 : 0;
  const { records, stats } = readCatalog(csv, { removedIds: removedGutenbergIds(), maxRejectedShare, previousCount });
  const files = buildIndexFiles(records, stats, importedAt, createHash('sha256').update(bytes).digest('hex'));

  rmSync(temp, { recursive: true, force: true });
  let raw = 0, gz = 0;
  for (const [path, body] of files) {
    const target = join(temp, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
    raw += Buffer.byteLength(body); gz += gzipSync(body).length;
  }
  JSON.parse(readFileSync(join(temp, 'meta.json'), 'utf8'));

  // Swap: the old index stays whole until the new one is complete on disk.
  rmSync(previous, { recursive: true, force: true });
  if (existsSync(out)) renameSync(out, previous);
  try { renameSync(temp, out); } catch (e) { if (existsSync(previous)) renameSync(previous, out); throw e; }
  rmSync(previous, { recursive: true, force: true });

  const mb = (n: number) => `${(n / 1048576).toFixed(2)} MB`;
  console.log(`Imported ${stats.kept} records dated ${importedAt} into ${out}`);
  console.log(`  rows read: ${stats.dataRows}; malformed rows rejected: ${stats.rejected}; not books (audio, images, data): ${stats.skippedNotText}; manually removed: ${stats.skippedRemoved}`);
  stats.rejectedExamples.forEach(e => console.log(`  rejected ${e}`));
  console.log(`  files: ${files.size}; size on disk: ${mb(raw)}; compressed for download: ${mb(gz)}; took ${((performance.now() - started) / 1000).toFixed(1)} s`);
} catch (e) {
  rmSync(temp, { recursive: true, force: true });
  fail(e instanceof ImportError ? e.message : `Unexpected error: ${(e as Error).message}`);
}
