export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
/** Credit only the newly encountered extent of a document for this day. */
export function newEncounteredWords(previous: number, next: number) {
  return Math.max(0, Math.floor(next) - Math.max(0, previous));
}
export function positionPercent(index: number, count: number) {
  return count <= 1 ? 0 : Math.min(100, Math.max(0, index / (count - 1) * 100));
}
