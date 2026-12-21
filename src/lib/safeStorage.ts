/**
 * The one place the app reads and writes browser storage.
 *
 * Browsers can refuse storage outright (private modes, blocked cookies) or
 * refuse a write (storage full). Either way the app must keep working, so a
 * value that cannot be stored is kept in memory for the life of the tab.
 */
export const STORAGE_PROBLEM_EVENT = 'clearread-storage-problem';

export interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
  /** True once a value could not be stored in the browser. */
  readonly degraded: boolean;
}

export function createSafeStorage(getReal: () => Storage | null | undefined, onProblem?: () => void): SafeStorage {
  const memory = new Map<string, string>();
  let degraded = false;
  const real = () => {
    try { return getReal() ?? null; } catch { return null; }
  };
  const problem = () => {
    if (degraded) return;
    degraded = true;
    try { onProblem?.(); } catch { /* a notice must never break a write */ }
  };
  return {
    get degraded() { return degraded; },
    getItem(key) {
      if (memory.has(key)) return memory.get(key)!;
      try { return real()?.getItem(key) ?? null; } catch { return null; }
    },
    setItem(key, value) {
      try {
        const store = real();
        if (!store) throw new Error('storage unavailable');
        store.setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
        problem();
      }
    },
    removeItem(key) {
      memory.delete(key);
      try { real()?.removeItem(key); } catch { /* nothing stored, nothing to remove */ }
    },
    clear() {
      memory.clear();
      try { real()?.clear(); } catch { /* nothing stored, nothing to clear */ }
    },
  };
}

const announce = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(STORAGE_PROBLEM_EVENT));
};

/** Kept between visits when the browser allows it. */
export const safeLocal = createSafeStorage(() => window.localStorage, announce);
/** Kept for this tab only. */
export const safeSession = createSafeStorage(() => window.sessionStorage, announce);

export const storageDegraded = () => safeLocal.degraded || safeSession.degraded;
