export type BackupFrequency = 'daily' | 'weekly';
export type BackupSchedule = { frequency: BackupFrequency; hour: number; minute: number; weekday: number };

export function parseBackupSchedule(value: string): BackupSchedule | null {
  const parts = value.trim().split(/\s+/);
  if (parts.length !== 5 || parts[2] !== '*' || parts[3] !== '*') return null;
  if (!/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1]) || !/^(\*|[0-6])$/.test(parts[4])) return null;
  const minute = Number(parts[0]);
  const hour = Number(parts[1]);
  if (minute > 59 || hour > 23) return null;
  return { frequency: parts[4] === '*' ? 'daily' : 'weekly', hour, minute, weekday: parts[4] === '*' ? 0 : Number(parts[4]) };
}

export function canManageBackups(roles: string[]): boolean {
  return roles.includes('admin');
}