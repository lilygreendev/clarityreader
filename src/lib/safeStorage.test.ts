/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { createSafeStorage } from './safeStorage';

function fakeStorage(full = false): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => { if (full) throw new Error('QuotaExceededError'); data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    clear: () => data.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

describe('safe storage', () => {
  test('blocked storage falls back to memory instead of throwing', () => {
    let problems = 0;
    const s = createSafeStorage(() => { throw new Error('SecurityError'); }, () => problems++);
    expect(s.getItem('draft')).toBeNull();
    s.setItem('draft', 'my text');
    s.setItem('other', 'x');
    expect(s.getItem('draft')).toBe('my text');
    expect(s.degraded).toBe(true);
    expect(problems).toBe(1);
    s.removeItem('draft');
    expect(s.getItem('draft')).toBeNull();
  });

  test('full storage keeps old values readable and new values in memory', () => {
    const real = fakeStorage(false);
    real.setItem('settings', 'old');
    const full = { ...real, setItem: () => { throw new Error('QuotaExceededError'); } } as Storage;
    const s = createSafeStorage(() => full);
    expect(s.getItem('settings')).toBe('old');
    s.setItem('settings', 'new');
    expect(s.getItem('settings')).toBe('new');
    expect(s.degraded).toBe(true);
  });

  test('working storage is used directly', () => {
    const real = fakeStorage();
    const s = createSafeStorage(() => real);
    s.setItem('a', '1');
    expect(real.getItem('a')).toBe('1');
    expect(s.degraded).toBe(false);
    s.clear();
    expect(s.getItem('a')).toBeNull();
  });
});
