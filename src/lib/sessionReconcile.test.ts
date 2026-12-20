import { test, expect } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { reconcileCreatedSession, sharedLinksKey } from './sessionReconcile';
import type { ReadingSession } from '@/types/reading';
test('pending comments and position survive cloud id reconciliation', () => {
  const cloud: ReadingSession = { id:'00000000-0000-0000-0000-000000000001', name:'Synthetic', text:'Synthetic text', bookmarks:[], annotations:[], highlights:[], progress:0, createdAt:1, updatedAt:1 };
  const annotations = [{ id:'n', chunkId:'c', note:'Synthetic comment', highlightedText:'Synthetic text', createdAt:2 }];
  const result = reconcileCreatedSession(cloud, { id:'temporary', annotations, progress:50 });
  expect(result.id).toBe(cloud.id);
  expect(result.annotations).toEqual(annotations);
  expect(result.progress).toBe(50);
});
test('private shared-link caches do not cross account identities', () => {
  const client = new QueryClient();
  client.setQueryData(sharedLinksKey('account-a'), [{title:'Synthetic private title'}]);
  expect(client.getQueryData(sharedLinksKey('account-b'))).toBeUndefined();
  client.removeQueries({queryKey:['my-shared-links']});
  expect(client.getQueryData(sharedLinksKey('account-a'))).toBeUndefined();
  client.clear();
});
