/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { chunkText, restoreSessionAnnotations } from './textProcessor';
import type { Annotation } from '../types/reading';

describe('saved session comments', () => {
  test('saved comments attach to the same paragraph after reloading and reprocessing', () => {
    const text = 'The first paragraph explains the reaction.\n\nThe second paragraph explains the population.';
    const original = chunkText(text);
    const comment: Annotation = {
      id: 'comment-1', chunkId: original[1].id, note: 'Remember the population formula.',
      highlightedText: original[1].content.slice(0, 50), createdAt: 123,
    };
    const saved = JSON.parse(JSON.stringify({ text, annotations: [comment] }));
    const restored = chunkText(saved.text);
    expect(restored[1].id).toBe(original[1].id);
    expect(restoreSessionAnnotations(saved.annotations, restored).filter(a => a.chunkId === restored[1].id))
      .toEqual([comment]);
    expect(chunkText(saved.text)[1].id).toBe(restored[1].id);
  });

  test('comments from older sessions with random paragraph IDs are recovered', () => {
    const chunks = chunkText('The first paragraph explains the reaction.\n\nThe second paragraph explains the population.');
    const legacy: Annotation = {
      id: 'legacy-comment', chunkId: 'old-random-id', note: 'My saved comment',
      highlightedText: 'explains the population', createdAt: 456,
    };
    expect(restoreSessionAnnotations([legacy], chunks)).toEqual([{ ...legacy, chunkId: chunks[1].id }]);
  });

  test('identical paragraphs keep distinct comment anchors', () => {
    const text = 'A repeated paragraph with enough text.\n\nA repeated paragraph with enough text.';
    const chunks = chunkText(text);
    expect(chunks[0].id).not.toBe(chunks[1].id);
    expect(chunkText(text).map(chunk => chunk.id)).toEqual(chunks.map(chunk => chunk.id));
  });
});