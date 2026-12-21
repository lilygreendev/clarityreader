# Find a book: other sources

## What the installed catalog looked like

One record type (`EditionRecord`) held both approved editions and link-only titles. A title was "external only" when its rights fields were empty, and the text loader refused it. That protects text, but it did **not** separate discovery records from approved editions: both lived in the same list with the same permission fields. Importing 78,000 rows into that list would have put permission fields one edit away from every imported row.

## The separation now in place

| | Reviewed list | Other sources (new) |
|---|---|---|
| Where | `src/lib/catalog.ts` | `src/lib/discovery/` + `public/book-index/gutenberg/` |
| Record type | `EditionRecord` | `DiscoveryRecord` |
| Permission and rights fields | Yes, reviewed by hand | None exist |
| Text | Only through `loadEditionText` | None; cannot be added |
| Changed by an import | Never | Replaced as a whole |
| Manual removal | `withdrawn: true` | `removedRecords.ts`, never written by the importer |

A Project Gutenberg number joins the reviewed list only on the exact ID `gutenberg-<number>`. When the reviewed list has that ID, the reviewed record is shown (or hidden, if withdrawn) and the imported row is dropped. Titles are never compared.

No saved reading, database table or server function was touched.

## Status

- The Project Gutenberg list is built and tested but **switched off** (`GUTENBERG_DISCOVERY_ENABLED = false` in `src/lib/discovery/sources.ts`). Readers see no change from it.
- Live now in preview: the "Ready in Clarity" / "Other sources" headings, the "We couldn’t confirm a copy" wording, the new Bookshare address, the Open Library explanation and the optional web search link.

## Refreshing the list

1. Download `https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv` by hand (updated weekly; the file Project Gutenberg offers so that nobody crawls the site).
2. `bun scripts/import-gutenberg-catalog.ts /path/to/pg_catalog.csv`

The command never goes online. It checks the column headings, reads quoted fields properly, rejects malformed rows with a count, and refuses the whole file (leaving the current index untouched) when headings are wrong, the file is cut off, more than 1% of rows are malformed, or it has under half the records of the current index.

## Measurements (catalog file of 2026-12-21)

- 79,823 rows read, 0 malformed, 1,251 audio/image/data rows left out, 78,572 titles kept; 8 seconds.
- Index: 1,092 small files, 9.85 MB in the project, 4.07 MB compressed in total. None of it loads with the page or is stored for offline use.
- Opening Find a book: one 9 KB file. A search for "pride and prejudice": 3 more files, 46 KB uncompressed, about 0.1 s on the preview machine.

## Limits

- Other sources cannot be searched offline.
- Words must match from their start ("prej" finds "prejudice"; "judice" does not). "the", "a", "an", "of", "and", "in", "to" are ignored.
- Results are in eBook-number order, 20 at a time.
- The year shown is when Project Gutenberg added the record. The file has no year of first publication, so none is shown.
- The file has no ISBNs, so an ISBN never matches there.
- Open Library is a plain link, not an in-app search (see the question in chat).
- The existing reviewed record "The Gift of the Magi" (22440) is listed by Project Gutenberg as an audio recording.

## Review steps

1. Open Find a book: two headings, no "Search other sources" button.
2. Search a title that is not in the list: "We couldn’t confirm a copy. Try another title, author or ISBN."
3. `bun test src` (70 tests) and `python3 scripts/verify-find-book.py` (turns the list on for its own browser only).

## Rollback

- The new list is already off. To remove its files as well: `git rm -r public/book-index src/lib/discovery scripts/import-gutenberg-catalog.ts scripts/verify-find-book.py` is not enough on its own because the window imports the module, so use the full undo below.
- Full undo of this change: `git revert <commit of this change>` (the commit is named in the chat reply), or restore the version before this message in the editor history.
