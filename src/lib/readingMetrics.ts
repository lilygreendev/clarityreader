export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
/** Credit only the newly encountered extent of a document for this day. */
export function newEncounteredWords(previous: number, next: number) {
  return Math.max(0, Math.floor(next) - Math.max(0, previous));
}
export function positionPercent(index: number, count: number) {
  return count <= 1 ? 0 : Math.min(100, Math.max(0, index / (count - 1) * 100));
}

/* ---- Stats: every rule the Stats panel relies on, kept pure so it can be tested. ---- */

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Fastest reading the estimate accepts. A paragraph must stay on screen at least this long to count. */
export const MAX_WORDS_PER_MINUTE = 450;
export const minDwellMs = (words: number) => Math.max(1500, Math.ceil((words / MAX_WORDS_PER_MINUTE) * 60000));

/** Words to add for a paragraph, never taking a document past its own length on one day. */
export function creditedDelta(creditedSoFar: number, paragraphWords: number, documentWords: number) {
  return Math.max(0, Math.min(Math.floor(paragraphWords), Math.floor(documentWords) - Math.max(0, creditedSoFar)));
}

/** After a reload only a word total survives, so the paragraphs it covers are taken from the start of the text. */
export function leadingParagraphs(creditedSoFar: number, paragraphWords: number[]) {
  const done: number[] = [];
  let end = 0;
  for (let i = 0; i < paragraphWords.length; i++) {
    end += paragraphWords[i];
    if (end > creditedSoFar) break;
    done.push(i);
  }
  return done;
}

/** undefined means nothing was ever stored; 0 means stored and empty. */
export function formatDuration(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return 'Not recorded';
  if (seconds <= 0) return 'No time recorded';
  if (seconds < 60) return 'Under 1 min';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Day keys are local calendar dates; parse them as such (new Date('2026-12-20') would be UTC midnight). */
export function parseDay(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export const readableDay = (key: string) =>
  parseDay(key).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });

export function lastDays(count: number, now = new Date()) {
  return Array.from({ length: count }, (_, i) =>
    localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (count - 1 - i))));
}

export interface DayValue { day: string; label: string; value: number | null }

/** value is null for a day before anything was recorded (missing), 0 for a recorded period with no activity. */
export function daySeries(days: string[], values: Record<string, number>, firstRecordedDay: string | null): DayValue[] {
  return days.map(day => ({
    day,
    label: readableDay(day),
    value: values[day] > 0 ? values[day] : firstRecordedDay && day >= firstRecordedDay ? 0 : null,
  }));
}

export function summarizeSeries(series: DayValue[], label: string) {
  const active = series.filter(d => (d.value || 0) > 0);
  if (!active.length) return `${label}: nothing recorded in the last ${series.length} days.`;
  const total = active.reduce((sum, d) => sum + (d.value || 0), 0);
  const best = active.reduce((a, b) => ((b.value || 0) > (a.value || 0) ? b : a));
  return `${label}: ${total.toLocaleString()} in total, on ${active.length} of the last ${series.length} days. Highest: ${best.label}, ${(best.value || 0).toLocaleString()}.`;
}
