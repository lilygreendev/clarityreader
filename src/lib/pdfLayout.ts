/**
 * Turns the positioned text fragments of one PDF page into reading order.
 *
 * A PDF stores text in drawing order, which is often not reading order: a
 * right-hand column can be drawn before the left one. Lines are rebuilt from
 * positions, a two-column band is read left column first, and blank space
 * between lines becomes a paragraph break.
 */
export interface PdfFragment {
  text: string;
  /** Left edge, in page units. */
  x: number;
  /** Baseline measured from the bottom of the page (PDF convention). */
  y: number;
  width: number;
  height: number;
}

interface Segment { text: string; x: number; right: number; y: number; height: number }

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/**
 * Groups fragments on one baseline, then splits a row wherever the gap is wider than a word space.
 * Column gutters can be as narrow as 18pt, so the split has to be well under that.
 */
function toRows(fragments: PdfFragment[]): Segment[][] {
  const usable = fragments.filter(f => f.text.trim() && f.height > 0);
  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfFragment[][] = [];
  for (const f of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0].y - f.y) <= Math.max(row[0].height, f.height) * 0.5) row.push(f);
    else rows.push([f]);
  }
  return rows.map(row => {
    row.sort((a, b) => a.x - b.x);
    const segments: Segment[] = [];
    for (const f of row) {
      const last = segments[segments.length - 1];
      const gap = last ? f.x - last.right : 0;
      if (last && gap <= Math.max(f.height, 10)) {
        const needsSpace = gap > f.height * 0.15 && !last.text.endsWith(' ') && !f.text.startsWith(' ');
        last.text += (needsSpace ? ' ' : '') + f.text;
        last.right = Math.max(last.right, f.x + f.width);
        last.height = Math.max(last.height, f.height);
      } else {
        segments.push({ text: f.text, x: f.x, right: f.x + f.width, y: f.y, height: f.height });
      }
    }
    return segments;
  });
}

/** Joins the pieces of one row that sit on the same side of a gutter (or the whole row) into one line. */
const asLine = (segments: Segment[]): Segment => ({
  ...segments[0], text: segments.map(s => s.text).join(' '), right: segments[segments.length - 1].right,
});

/** The x position of a column gutter, or null when the page is one column. */
function findGutter(rows: Segment[][], pageWidth: number): number | null {
  const mids: number[] = [];
  for (const row of rows) {
    for (let i = 0; i + 1 < row.length; i++) {
      const mid = (row[i].right + row[i + 1].x) / 2;
      if (mid > pageWidth * 0.25 && mid < pageWidth * 0.75) mids.push(mid);
    }
  }
  if (mids.length < 3) return null;
  const gutter = median(mids);
  // A real gutter is an empty strip: several rows have text on both sides and nothing across it.
  const split = rows.filter(row =>
    row.some(s => s.right <= gutter) && row.some(s => s.x >= gutter) && !row.some(s => s.x < gutter && s.right > gutter));
  return split.length >= 3 ? gutter : null;
}

function joinParagraphs(lines: Segment[]): string[] {
  const paragraphs: string[] = [];
  let current: string[] = [];
  let prev: Segment | null = null;
  for (const line of lines) {
    const text = line.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const size = Math.max(line.height, prev?.height ?? 0);
    const starts = prev !== null && (
      prev.y - line.y > size * 1.7 ||      // blank space above
      line.y > prev.y ||                   // jumped back up: a new column
      line.x - prev.x > size * 0.8         // first-line indent
    );
    if (starts && current.length) { paragraphs.push(current.join(' ')); current = []; }
    current.push(text);
    prev = line;
  }
  if (current.length) paragraphs.push(current.join(' '));
  return paragraphs;
}

/** Paragraphs of one page, in reading order. */
export function pageParagraphs(fragments: PdfFragment[], pageWidth: number): string[] {
  const rows = toRows(fragments);
  const gutter = findGutter(rows, pageWidth);
  if (gutter === null) {
    return joinParagraphs(rows.map(asLine));
  }

  const out: string[] = [];
  let band: Segment[][] = [];
  const flushBand = () => {
    if (!band.length) return;
    const side = (keep: (s: Segment) => boolean) =>
      band.map(row => row.filter(keep)).filter(parts => parts.length).map(asLine);
    const left = side(s => (s.x + s.right) / 2 < gutter);
    const right = side(s => (s.x + s.right) / 2 >= gutter);
    out.push(...joinParagraphs(left), ...joinParagraphs(right));
    band = [];
  };
  let single: Segment[] = [];
  const flushSingle = () => { if (single.length) { out.push(...joinParagraphs(single)); single = []; } };
  for (const row of rows) {
    const crosses = row.some(s => s.x < gutter && s.right > gutter);
    if (crosses) {
      flushBand();
      single.push(asLine(row));
    } else {
      flushSingle();
      band.push(row);
    }
  }
  flushBand();
  flushSingle();
  return out;
}

/** True when a PDF holds too little real text to be anything but a scan. */
export function looksScanned(text: string): boolean {
  return text.replace(/\s/g, '').length < 50;
}
