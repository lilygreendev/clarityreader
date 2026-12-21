/**
 * Manual removals from the Project Gutenberg discovery list. Hand-maintained:
 * the importer reads this file and never writes it, so a catalog refresh
 * cannot bring a removed record back. Takes effect in the book finder at once,
 * and the record is left out of the index at the next import.
 *
 * Add the numeric eBook number, the date and a short reason.
 */
export interface RemovedRecord { id: number; date: string; reason: string }

export const REMOVED_GUTENBERG_RECORDS: RemovedRecord[] = [];

export const removedGutenbergIds = (list: RemovedRecord[] = REMOVED_GUTENBERG_RECORDS) => new Set(list.map(r => r.id));
