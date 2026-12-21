import { describe, test, expect } from 'bun:test';
import { localDay, newEncounteredWords, positionPercent } from './readingMetrics';
describe('encounter estimates', () => {
  test('only newly passed extent is credited', () => {
    expect(newEncounteredWords(0, 16)).toBe(16);
    expect(newEncounteredWords(16, 16)).toBe(0);
    expect(newEncounteredWords(16, 10)).toBe(0);
    expect(newEncounteredWords(16, 20)).toBe(4);
  });
  test('local days use calendar fields rather than UTC', () => {
    expect(localDay(new Date(2026, 11, 20, 23, 59))).toBe('2026-12-20');
  });
  test('session paragraph position is bounded and reusable', () => {
    expect(positionPercent(1, 3)).toBe(50);
    expect(positionPercent(2, 3)).toBe(100);
    expect(positionPercent(0, 1)).toBe(0);
  });
});

import { countWords, minDwellMs, creditedDelta, leadingParagraphs, formatDuration, readableDay, lastDays, daySeries, summarizeSeries } from './readingMetrics';
describe('stats rules', () => {
  test('a positive duration under 60 seconds is "Under 1 min"; zero and missing differ', () => {
    expect(formatDuration(1)).toBe('Under 1 min');
    expect(formatDuration(59)).toBe('Under 1 min');
    expect(formatDuration(60)).toBe('1 min');
    expect(formatDuration(3725)).toBe('1 h 2 min');
    expect(formatDuration(0)).toBe('No time recorded');
    expect(formatDuration(undefined)).toBe('Not recorded');
  });
  test('a paragraph needs time on screen before it counts', () => {
    expect(minDwellMs(45)).toBe(6000);
    expect(minDwellMs(2)).toBe(1500);
  });
  test('re-reading never takes a document past its own length in a day', () => {
    expect(creditedDelta(0, 20, 50)).toBe(20);
    expect(creditedDelta(40, 20, 50)).toBe(10);
    expect(creditedDelta(50, 20, 50)).toBe(0);
  });
  test('a reloaded total maps to the leading paragraphs only', () => {
    expect(leadingParagraphs(0, [10, 10, 10])).toEqual([]);
    expect(leadingParagraphs(20, [10, 10, 10])).toEqual([0, 1]);
    expect(leadingParagraphs(25, [10, 10, 10])).toEqual([0, 1]);
  });
  test('day labels use the local calendar date and cross midnight and month ends', () => {
    expect(readableDay('2026-12-20')).toBe('Sun, Dec 20');
    expect(lastDays(3, new Date(2027, 0, 1, 0, 0, 5))).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(localDay(new Date(2026, 11, 21, 0, 0, 1))).toBe('2026-12-21');
  });
  test('missing days stay distinct from zero days', () => {
    const s = daySeries(['2026-12-18', '2026-12-19', '2026-12-20'], { '2026-12-19': 40 }, '2026-12-19');
    expect(s.map(d => d.value)).toEqual([null, 40, 0]);
    expect(summarizeSeries(s, 'Estimated words read')).toBe('Estimated words read: 40 in total, on 1 of the last 3 days. Highest: Sat, Dec 19, 40.');
    expect(summarizeSeries(daySeries(['2026-12-20'], {}, null), 'Words saved')).toBe('Words saved: nothing recorded in the last 1 days.');
  });
  test('words are counted without empty pieces', () => {
    expect(countWords('  one two\n three ')).toBe(3);
  });
});
