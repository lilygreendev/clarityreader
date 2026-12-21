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
