import { describe, test, expect } from 'bun:test';
import {
  OPEN_LIBRARY_PROBLEM_TEXT, OpenLibraryError, openLibraryLanguage,
  parseOpenLibraryResponse, searchOpenLibrary,
} from './openLibrary';
import type { OpenLibraryProblem } from './openLibrary';

async function problemOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'none';
  } catch (e) {
    return e instanceof OpenLibraryError ? e.problem : `other:${String(e)}`;
  }
}

const GOOD = {
  providerId: '/works/OL102749W',
  title: 'Moby Dick',
  authors: 'Herman Melville',
  firstPublishYear: 1851,
  languages: ['eng'],
};

describe('open library search', () => {
  test('a passage, a link or a file name is refused before anything is sent', async () => {
    const sent: unknown[] = [];
    const call = async (body: unknown) => { sent.push(body); return { results: [], total: 0, page: 1 }; };
    const refused = [
      'https://example.com/moby-dick',
      'C:\\Users\\me\\moby-dick.pdf',
      'moby.dick.pdf',
      'www.openlibrary.org/works/OL102749W',
      'one two three four five six seven eight nine ten eleven twelve thirteen',
      'Call me Ishmael. Some years ago — never mind how long precisely — having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little.',
      '',
      '   ',
    ];
    for (const query of refused) {
      expect(await problemOf(searchOpenLibrary(query, { call }))).toBe('rejected');
    }
    expect(sent).toEqual([]);
  });

  test('the typed words are trimmed and nothing else is sent', async () => {
    const sent: { query: string; page: number; limit: number }[] = [];
    const call = async (body: { query: string; page: number; limit: number }) => {
      sent.push(body);
      return { results: [GOOD], total: 1493, page: 1 };
    };
    const found = await searchOpenLibrary('  moby dick  ', { call });
    expect(sent).toEqual([{ query: 'moby dick', page: 1, limit: 10 }]);
    expect(found.total).toBe(1493);
    expect(found.page).toBe(1);
    expect(found.records).toEqual([{
      provider: 'Open Library',
      providerId: '/works/OL102749W',
      title: 'Moby Dick',
      authors: 'Herman Melville',
      firstPublishYear: 1851,
      languages: ['eng'],
      url: 'https://openlibrary.org/works/OL102749W',
    }]);
  });

  test('a busy answer says the shared limit was reached', async () => {
    const call = async () => { throw new OpenLibraryError('busy'); };
    expect(await problemOf(searchOpenLibrary('moby dick', { call }))).toBe('busy');
  });

  test('a search that never answers is stopped', async () => {
    const call = () => new Promise(() => { /* never settles */ });
    expect(await problemOf(searchOpenLibrary('moby dick', { call, timeoutMs: 25 }))).toBe('timeout');
  });

  test('a network failure says the source could not be reached', async () => {
    const call = async () => { throw new TypeError('Failed to fetch'); };
    expect(await problemOf(searchOpenLibrary('moby dick', { call }))).toBe('unavailable');
  });

  test('offline is reported without a request', async () => {
    let called = false;
    const call = async () => { called = true; return { results: [GOOD], total: 1, page: 1 }; };
    expect(await problemOf(searchOpenLibrary('moby dick', { call, isOnline: () => false }))).toBe('offline');
    expect(called).toBe(false);
  });

  test('malformed rows are dropped rather than shown', () => {
    const parsed = parseOpenLibraryResponse({
      results: [
        GOOD,
        { providerId: 'https://openlibrary.org/works/OL1W', title: 'Absolute address' },
        { providerId: '/works/OL2W', title: '   ' },
        { providerId: '/works/OL3W', title: 'No authors', authors: 42, firstPublishYear: 'x', languages: 'eng' },
        null,
      ],
      total: 'many',
      page: 0,
    });
    expect(parsed.records.map(r => r.providerId)).toEqual(['/works/OL102749W', '/works/OL3W']);
    expect(parsed.records[1]).toMatchObject({ authors: '', firstPublishYear: null, languages: [] });
    expect(parsed.records[0].url).toBe('https://openlibrary.org/works/OL102749W');
    expect(parsed.total).toBe(2);
    expect(parsed.page).toBe(1);
  });

  test('an empty or misshapen answer is an empty search, not a crash', () => {
    for (const raw of [null, undefined, {}, { results: 'no' }, { results: [], total: 0, page: 1 }]) {
      const parsed = parseOpenLibraryResponse(raw);
      expect(parsed.records).toEqual([]);
      expect(parsed.total).toBe(0);
      expect(parsed.page).toBe(1);
    }
  });

  test('every problem has a message that says what to do', () => {
    const problems: OpenLibraryProblem[] = ['offline', 'busy', 'timeout', 'rejected', 'unavailable'];
    expect(problems.length).toBe(Object.keys(OPEN_LIBRARY_PROBLEM_TEXT).length);
    for (const problem of problems) {
      expect(OPEN_LIBRARY_PROBLEM_TEXT[problem].length).toBeGreaterThan(20);
    }
    expect(OPEN_LIBRARY_PROBLEM_TEXT.busy).toContain('Try again');
    expect(OPEN_LIBRARY_PROBLEM_TEXT.timeout).toContain('Try again');
    expect(OPEN_LIBRARY_PROBLEM_TEXT.unavailable).toContain('Try again');
    expect(OPEN_LIBRARY_PROBLEM_TEXT.offline).toContain('offline');
    expect(OPEN_LIBRARY_PROBLEM_TEXT.rejected).toContain('will not be sent');
  });

  test('a language code is named only when it can be named', () => {
    expect(openLibraryLanguage('eng')).toBe('English');
    expect(openLibraryLanguage('und')).toBeNull();
    expect(openLibraryLanguage('zzz')).toBeNull();
  });
});
