import { describe, expect, test } from 'bun:test';
import { canManageBackups, parseBackupSchedule } from './backupSchedule';

describe('whole-app backup access', () => {
  test('ordinary accounts cannot manage whole-app backups', () => {
    expect(canManageBackups(['user'])).toBe(false);
    expect(canManageBackups([])).toBe(false);
    expect(canManageBackups(['admin'])).toBe(true);
  });
  test('existing reading and analytics backup times load without changing them', () => {
    expect(parseBackupSchedule('0 3 * * *')).toEqual({ frequency: 'daily', hour: 3, minute: 0, weekday: 0 });
    expect(parseBackupSchedule('15 3 * * *')).toEqual({ frequency: 'daily', hour: 3, minute: 15, weekday: 0 });
  });
  test('unsupported or invalid schedules are not silently converted', () => {
    expect(parseBackupSchedule('60 3 * * *')).toBeNull();
    expect(parseBackupSchedule('0 24 * * *')).toBeNull();
    expect(parseBackupSchedule('*/5 * * * *')).toBeNull();
  });
});