import type { ReadingSession } from '@/types/reading';
/** Keep pending edits, but always use the durable server identity. */
export function reconcileCreatedSession(cloud: ReadingSession, edits: Partial<ReadingSession>): ReadingSession {
  return { ...cloud, ...edits, id: cloud.id };
}
export const sharedLinksKey = (userId?: string) => ['my-shared-links', userId] as const;
