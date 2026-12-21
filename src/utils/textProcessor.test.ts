/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { chunkText, renderChunkHtml, restoreSessionAnnotations } from './textProcessor';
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
describe('no text is dropped', () => {
  test('short paragraphs and list items stay in the reader', () => {
    const chunks = chunkText('A normal opening paragraph of text.\n\n"Yes."\n\n• Apples\n\nChapter 2\n\nA normal closing paragraph of text.');
    expect(chunks.map(c => c.content)).toEqual(['A normal opening paragraph of text.', '"Yes."', '• Apples', 'Chapter 2', 'A normal closing paragraph of text.']);
  });

  test('a long complex paragraph keeps short sentences and text after the last full stop', () => {
    const filler = 'Notwithstanding the aforementioned considerations, the committee subsequently endeavoured to ascertain whether the methodology was appropriate. ';
    const text = filler.repeat(4) + 'Why not? It ends without a full stop';
    const joined = chunkText(text).map(c => c.content).join(' ');
    expect(joined).toContain('Why not?');
    expect(joined).toContain('It ends without a full stop');
    expect(joined.replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' ').trim());
  });

  test('a comment follows its paragraph when the paragraph moves to a new position', () => {
    const before = chunkText('The first paragraph explains the reaction.\n\nThe second paragraph explains the population.');
    const comment: Annotation = { id: 'c1', chunkId: before[1].id, note: 'Note', highlightedText: '', createdAt: 1 };
    const after = chunkText('The first paragraph explains the reaction.\n\n"Yes."\n\nThe second paragraph explains the population.');
    expect(restoreSessionAnnotations([comment], after)[0].chunkId).toBe(after[2].id);
  });
});

describe('paragraph display', () => {
  test('angle brackets and ampersands in the text are shown, not read as markup', () => {
    const html = renderChunkHtml('If a<b and c>d then List<String> & more');
    expect(html).toBe('If a&lt;b and c&gt;d then List&lt;String&gt; &amp; more');
  });

  test('a highlighted word that also appears in the markup does not break the paragraph', () => {
    const html = renderChunkHtml('The class and the mark of the user', { highlights: ['user', 'class', 'mark'] });
    expect(html).toBe('The <mark class="user-highlight">class</mark> and the <mark class="user-highlight">mark</mark> of the <mark class="user-highlight">user</mark>');
  });

  test('bionic bolding leaves symbols and formula placeholders alone', () => {
    const html = renderChunkHtml('Tom & Ann \uE0000\uE001', { bionic: true });
    expect(html).toBe('<strong class="bionic-bold">To</strong>m &amp; <strong class="bionic-bold">An</strong>n \uE0000\uE001');
  });

  test('key words are marked as whole words only', () => {
    expect(renderChunkHtml('A key in a monkey', { keywords: ['key'] })).toBe('A <span class="keyword-highlight">key</span> in a monkey');
  });
});
