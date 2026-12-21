import { describe, test, expect } from 'bun:test';
import {
  EditionRecord, canReadInClarity, editionAllows, editionChunks, effectivePermissions, getEdition,
  listEditions, loadEditionText, openLibraryUrl, safeOutboundQuery, searchCatalog, worldCatUrl,
} from './catalog';

const external: EditionRecord = {
  editionId: 'ext-1', revision: 1, title: 'Borrowed Title', author: 'Ann Other', language: 'fr', languageName: 'French',
  translator: null, provider: 'Somewhere', sourceUrl: 'https://example.org/x', isbns: ['978-0-00-000000-2'],
  rightsEvidence: null, geographicScope: null, reviewDate: null,
};
const text = { 'ext-1': [{ id: 'p1', text: 'Text that must never load.' }] };

describe('catalog access', () => {
  test('the demo opens with its exact four paragraphs and fixed IDs', () => {
    const chunks = editionChunks('empty-chair-en-v1')!;
    expect(chunks.map(c => c.id)).toEqual(['p1', 'p2', 'p3', 'p4'].map(p => `empty-chair-en-v1-${p}`));
    expect(chunks[0].content).toBe('Every Thursday, June took a picture of the chess club for the school paper. Every Thursday, the players dragged an empty chair into the front row.');
    expect(chunks[3].content).toBe('In November, the paper printed a photograph of the entire chess club. It was a little crooked. June liked it better that way.');
  });
  test('the two outbound records have no loadable text', () => {
    for (const id of ['gutenberg-22440', 'standardebooks-jane-austen-pride-and-prejudice']) {
      expect(getEdition(id)).not.toBeNull();
      expect(loadEditionText(id)).toBeNull();
      expect(editionChunks(id)).toBeNull();
      expect(canReadInClarity(getEdition(id)!)).toBe(false);
    }
  });
  test('unknown rights stay external even when text exists', () => {
    expect(loadEditionText('ext-1', [external], text)).toBeNull();
    expect(Object.values(effectivePermissions(external))).toEqual(['unknown', 'unknown', 'unknown', 'unknown', 'unknown']);
  });
  test('a display permission without rights evidence is ignored', () => {
    const claimed = { ...external, permissions: { display: 'allowed' as const } };
    expect(loadEditionText('ext-1', [claimed], text)).toBeNull();
  });
  test('evidence plus display permission opens, and only that permission', () => {
    const approved = { ...external, rightsEvidence: 'Checked licence', permissions: { display: 'allowed' as const } };
    expect(loadEditionText('ext-1', [approved], text)).toHaveLength(1);
    expect(editionAllows(approved, 'redistribution')).toBe(false);
    expect(editionAllows(approved, 'offlineStorage')).toBe(false);
  });
  test('a withdrawn record disappears from search and the loader', () => {
    const gone = { ...external, rightsEvidence: 'Checked licence', permissions: { display: 'allowed' as const }, withdrawn: true };
    expect(listEditions([gone])).toEqual([]);
    expect(searchCatalog('borrowed', 'all', [gone])).toEqual([]);
    expect(loadEditionText('ext-1', [gone], text)).toBeNull();
  });
  test('the demo is not cleared for sharing or downloads', () => {
    const demo = getEdition('empty-chair-en-v1')!;
    expect(editionAllows(demo, 'redistribution')).toBe(false);
    expect(editionAllows(demo, 'downloadableFormats')).toBe(false);
  });
});

describe('catalog search', () => {
  test('matches title or author words', () => {
    expect(searchCatalog('empty chair').map(r => r.editionId)).toEqual(['empty-chair-en-v1']);
    expect(searchCatalog('austen').map(r => r.title)).toEqual(['Pride and Prejudice']);
    expect(searchCatalog('o. henry').map(r => r.title)).toEqual(['The Gift of the Magi']);
    expect(searchCatalog('moby dick')).toEqual([]);
  });
  test('ISBN must match exactly', () => {
    expect(searchCatalog('9780000000002', 'all', [external])).toHaveLength(1);
    expect(searchCatalog('978-0-00-000000-2', 'all', [external])).toHaveLength(1);
    expect(searchCatalog('9780000000003', 'all', [external])).toEqual([]);
    expect(searchCatalog('9780000000002')).toEqual([]);
  });
  test('language filter', () => {
    expect(searchCatalog('', 'en')).toHaveLength(3);
    expect(searchCatalog('', 'fr')).toEqual([]);
    expect(searchCatalog('', 'fr', [external])).toHaveLength(1);
  });
});

describe('outbound searches', () => {
  test('a title is passed on', () => {
    expect(safeOutboundQuery('  Moby Dick ')).toBe('Moby Dick');
    expect(worldCatUrl('Moby Dick')).toBe('https://search.worldcat.org/search?q=Moby%20Dick');
    expect(openLibraryUrl('Moby Dick')).toBe('https://openlibrary.org/search?q=Moby%20Dick');
  });
  test('passages, file names and links are never sent', () => {
    const passage = 'It was a long afternoon and nobody in the house wanted to be the first one to say what had happened.';
    for (const q of [passage, 'two\nlines', 'my-diary.pdf', 'notes.docx', 'https://example.com/a', 'example.com', 'C:\\docs\\a', 'me@home']) {
      expect(safeOutboundQuery(q)).toBeNull();
      expect(worldCatUrl(q)).toBe('https://search.worldcat.org/');
      expect(openLibraryUrl(q)).toBe('https://openlibrary.org/');
    }
  });
});
