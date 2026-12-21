import { describe, test, expect } from 'bun:test';
import { EditionRecord } from './catalog';
import {
  CANONICAL_ORIGIN, buildPassageLink, canSharePassage, findPlace, foldForMatch, forgetPlace, keepForParagraphs,
  passageOrigin, readPlace, resolvePassage, savePlace, startingParagraph,
} from './passage';

const base: EditionRecord = {
  editionId: 'ext-1', revision: 1, title: 'Borrowed Title', author: 'Ann Other', language: 'fr', languageName: 'French',
  translator: null, provider: 'Somewhere', sourceUrl: 'https://example.org/x', isbns: [],
  rightsEvidence: null, geographicScope: null, reviewDate: null,
};
const texts = { 'ext-1': [{ id: 'p1', text: 'One.' }, { id: 'p2', text: 'Two.' }] };
const memoryStore = () => {
  const data: Record<string, string> = {};
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; }, removeItem: (k: string) => { delete data[k]; } };
};

describe('find my place', () => {
  const doc = [
    { id: 'a', text: 'Every Thursday, June took a picture.\nEvery   Thursday, the players dragged a chair.' },
    { id: 'b', text: '“Who are you saving that seat for?” she asked. It wasn’t clear.' },
  ];
  test('ignores case, spacing and quote style, and reports original offsets', () => {
    const [m] = findPlace(doc, '"WHO are   you saving');
    expect(m.paragraphId).toBe('b');
    expect(doc[1].text.slice(m.start, m.end)).toBe('“Who are you saving');
    expect(m.match).toBe('“Who are you saving');
    const [apostrophe] = findPlace(doc, "wasn't clear");
    expect(apostrophe.match).toBe('wasn’t clear');
  });
  test('a repeated phrase returns every place, with the original line break kept', () => {
    const hits = findPlace(doc, 'every thursday,');
    expect(hits.map(h => [h.paragraphId, h.start])).toEqual([['a', 0], ['a', 37]]);
    expect(hits[1].match).toBe('Every   Thursday,');
    expect(hits[0].after).toContain('\n');
  });
  test('never invents a match', () => {
    expect(findPlace(doc, 'every friday')).toEqual([]);
    expect(findPlace(doc, 'page 12')).toEqual([]);
    expect(findPlace(doc, 'Thursdays')).toEqual([]);
    expect(findPlace(doc, ' a ')).toEqual([]);
    expect(findPlace(doc, '')).toEqual([]);
  });
  test('the folded copy maps every character back to the original', () => {
    const { folded, map } = foldForMatch('A  “B”\n c');
    expect(folded).toBe('a "b" c');
    expect(map).toEqual([0, 1, 3, 4, 5, 6, 8]);
  });
});

describe('passage links', () => {
  test('the example link is built from IDs only', () => {
    const link = buildPassageLink({ editionId: 'empty-chair-en-v1', from: 'p2', to: 'p3', origin: CANONICAL_ORIGIN });
    expect(link).toEqual({ ok: true, url: 'https://clarityreader.app/read/empty-chair-en-v1?from=p2&to=p3' });
  });
  test('a valid link resolves to the exact range', () => {
    const r = resolvePassage('empty-chair-en-v1', 'p2', 'p3');
    expect(r.ok && r.range).toEqual({ fromIndex: 1, toIndex: 2 });
    const single = resolvePassage('empty-chair-en-v1', 'p4', null);
    expect(single.ok && single.range).toEqual({ fromIndex: 3, toIndex: 3 });
    const whole = resolvePassage('empty-chair-en-v1', null, null);
    expect(whole.ok && whole.range).toBeNull();
  });
  test('private documents cannot be shared', () => {
    for (const id of [null, undefined, '', 'chunk-0-1x2y3z', 'session-1700000000000', '6f1c2c1e-7a55-4a55-9a55-0123456789ab']) {
      expect(canSharePassage(id)).toBe(false);
      expect(buildPassageLink({ editionId: id, from: 'p1', to: 'p1' }).ok).toBe(false);
    }
  });
  test('unknown rights are refused even when text exists', () => {
    expect(resolvePassage('ext-1', 'p1', 'p2', [base], texts)).toMatchObject({ ok: false, problem: 'not-available' });
    const claimed = { ...base, permissions: { display: 'allowed' as const } };
    expect(buildPassageLink({ editionId: 'ext-1', from: 'p1', to: 'p2' }, [claimed], texts)).toEqual({ ok: false, problem: 'not-available' });
    expect(resolvePassage('gutenberg-22440', null, null)).toMatchObject({ ok: false, problem: 'not-available' });
    const approved = { ...base, rightsEvidence: 'Checked licence', permissions: { display: 'allowed' as const } };
    expect(buildPassageLink({ editionId: 'ext-1', from: 'p1', to: 'p2' }, [approved], texts).ok).toBe(true);
  });
  test('removed, unknown and wrong editions are told apart', () => {
    const gone = { ...base, rightsEvidence: 'Checked licence', permissions: { display: 'allowed' as const }, withdrawn: true };
    expect(resolvePassage('ext-1', 'p1', 'p2', [gone], texts)).toMatchObject({ ok: false, problem: 'removed' });
    expect(resolvePassage('no-such-book', 'p1', 'p2')).toMatchObject({ ok: false, problem: 'unknown-edition' });
    const other = resolvePassage('empty-chair-en-v2', 'p2', 'p3');
    expect(other).toMatchObject({ ok: false, problem: 'wrong-edition' });
    expect(other.ok === false && other.related?.editionId).toBe('empty-chair-en-v1');
  });
  test('invalid and reversed ranges are refused', () => {
    expect(resolvePassage('empty-chair-en-v1', 'p3', 'p2')).toMatchObject({ ok: false, problem: 'reversed' });
    for (const [from, to] of [['p9', 'p9'], ['p2', 'p9'], ['2', '3'], [null, 'p3'], ['P2', 'p3'], ['empty-chair-en-v1-p2', 'p3']] as const) {
      expect(resolvePassage('empty-chair-en-v1', from, to)).toMatchObject({ ok: false, problem: 'bad-paragraph' });
    }
    expect(buildPassageLink({ editionId: 'empty-chair-en-v1', from: 'p3', to: 'p2' })).toEqual({ ok: false, problem: 'reversed' });
  });
  test('raw text or notes cannot ride in a link', () => {
    for (const smuggled of ['At first she cropped it out.', 'p2&note=hello', 'p2#my note', 'p2?text=x', 'p2 ', '<b>p2</b>', 'p2/../x', 'p2%20note']) {
      expect(buildPassageLink({ editionId: 'empty-chair-en-v1', from: smuggled, to: 'p3' }).ok).toBe(false);
      expect(buildPassageLink({ editionId: 'empty-chair-en-v1', from: 'p2', to: smuggled }).ok).toBe(false);
      expect(buildPassageLink({ editionId: `empty-chair-en-v1${smuggled}`, from: 'p2', to: 'p3' }).ok).toBe(false);
    }
    const params = new URLSearchParams('from=p2&to=p3&note=secret&text=At+first+she&q=hello');
    const r = resolvePassage('empty-chair-en-v1', params.get('from'), params.get('to'));
    expect(r.ok && r.canonicalPath).toBe('/read/empty-chair-en-v1?from=p2&to=p3');
    const { url } = buildPassageLink({ editionId: 'empty-chair-en-v1', from: 'p2', to: 'p3' }) as { url: string };
    expect([...new URL(url).searchParams.keys()]).toEqual(['from', 'to']);
    expect(url).not.toMatch(/cropped|June|Sam/);
  });
  test('untrusted origins fall back to the real site', () => {
    for (const o of ['https://evil.example', 'http://clarityreader.app', 'https://clarityreader.app.evil.example', 'javascript:alert(1)',
      'http://localhost:8080', 'https://id-preview--00000000-0000-0000-0000-000000000000.lovable.app', '', null, undefined]) {
      expect(passageOrigin(o)).toBe(CANONICAL_ORIGIN);
      expect((buildPassageLink({ editionId: 'empty-chair-en-v1', from: 'p2', to: 'p3', origin: o }) as { url: string }).url)
        .toBe('https://clarityreader.app/read/empty-chair-en-v1?from=p2&to=p3');
    }
    expect(passageOrigin('https://clarityreader.lovable.app')).toBe('https://clarityreader.lovable.app');
    expect(passageOrigin('https://id-preview--41a8007e-209e-4b7e-a666-92a54c8a9642.lovable.app')).toMatch(/^https:\/\/id-preview--41a8007e/);
  });
});

describe('remembered place', () => {
  const paragraphs = [{ id: 'p1', text: '' }, { id: 'p2', text: '' }];
  test('a shared link wins over a remembered place', () => {
    expect(startingParagraph('p2', 'p4')).toEqual({ id: 'p2', source: 'link' });
    expect(startingParagraph(null, 'p4')).toEqual({ id: 'p4', source: 'resume' });
    expect(startingParagraph(null, null)).toEqual({ id: null, source: 'start' });
  });
  test('stores IDs only and can be forgotten', () => {
    const store = memoryStore();
    savePlace(store, 'ext-1', 'p2');
    expect(store.data).toEqual({ 'clearread-book-place': '{"ext-1":"p2"}' });
    expect(readPlace(store, 'ext-1', paragraphs)).toBe('p2');
    savePlace(store, 'ext-1', 'some typed words');
    expect(readPlace(store, 'ext-1', paragraphs)).toBe('p2');
    forgetPlace(store, 'ext-1');
    expect(store.data).toEqual({});
    expect(readPlace(store, 'ext-1', paragraphs)).toBeNull();
  });
  test('a place that no longer exists in the edition is ignored', () => {
    const store = memoryStore();
    savePlace(store, 'ext-1', 'p7');
    expect(readPlace(store, 'ext-1', paragraphs)).toBeNull();
    store.data['clearread-book-place'] = 'not json';
    expect(readPlace(store, 'ext-1', paragraphs)).toBeNull();
  });
});

test('work for paragraphs that left the screen is dropped', () => {
  expect(keepForParagraphs({ a: 'x', b: 'y' }, ['b', 'c'])).toEqual({ b: 'y' });
  const same = { a: 'x' };
  expect(keepForParagraphs(same, ['a'])).toBe(same);
});
