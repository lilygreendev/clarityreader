/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { looksScanned, pageParagraphs, PdfFragment } from './pdfLayout';

const line = (text: string, x: number, y: number): PdfFragment => ({ text, x, y, width: text.length * 5, height: 10 });

describe('PDF reading order', () => {
  test('lines are read top to bottom whatever order they were drawn in', () => {
    const page = [line('third line.', 72, 676), line('First line', 72, 700), line('second line', 72, 688)];
    expect(pageParagraphs(page, 612)).toEqual(['First line second line third line.']);
  });

  test('blank space between lines starts a new paragraph', () => {
    const page = [line('Heading', 72, 700), line('Body one', 72, 670), line('body two.', 72, 658), line('Next paragraph.', 72, 630)];
    expect(pageParagraphs(page, 612)).toEqual(['Heading', 'Body one body two.', 'Next paragraph.']);
  });

  test('the left column is read before the right one even when drawn second', () => {
    const page = [
      line('Title across the page that is long enough to span both of the columns here', 72, 720),
      line('Right one', 330, 690), line('right two', 330, 678), line('right three', 330, 666),
      line('Left one', 72, 690), line('left two', 72, 678), line('left three', 72, 666),
    ];
    expect(pageParagraphs(page, 612)).toEqual([
      'Title across the page that is long enough to span both of the columns here',
      'Left one left two left three',
      'Right one right two right three',
    ]);
  });

  test('a narrow 18pt gutter between justified columns still separates them', () => {
    const wide = (text: string, x: number, y: number): PdfFragment => ({ text, x, y, width: 225, height: 10 });
    const page = [0, 1, 2, 3].flatMap(i => [wide(`L${i}`, 72, 700 - 12 * i), wide(`R${i}`, 315, 700 - 12 * i)]);
    expect(pageParagraphs(page, 612)).toEqual(['L0 L1 L2 L3', 'R0 R1 R2 R3']);
  });

  test('a wide gap inside one column does not split its line into paragraphs', () => {
    const page: PdfFragment[] = [
      line('Left one', 72, 700), line('Right one', 330, 700),
      line('Left', 72, 688), line('two', 110, 688), line('Right two', 330, 688),
      line('Left three', 72, 676), line('Right three', 330, 676),
    ];
    expect(pageParagraphs(page, 612)).toEqual(['Left one Left two Left three', 'Right one Right two Right three']);
  });

  test('pieces of one line are joined without stray gaps', () => {
    const page: PdfFragment[] = [
      { text: 'Hel', x: 72, y: 700, width: 15, height: 10 },
      { text: 'lo', x: 87, y: 700, width: 10, height: 10 },
      { text: 'world', x: 102, y: 700, width: 25, height: 10 },
    ];
    expect(pageParagraphs(page, 612)).toEqual(['Hello world']);
  });

  test('a file with almost no text counts as a scan', () => {
    expect(looksScanned('  \n 12 \n')).toBe(true);
    expect(looksScanned('A real sentence with more than fifty letters of ordinary text in it.')).toBe(false);
  });
});
