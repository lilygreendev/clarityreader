import { Annotation, TextChunk } from '@/types/reading';
import DOMPurify from 'dompurify';

// Sanitize HTML content to prevent XSS attacks
const ALLOWED_TAGS = ['strong', 'br', 'mark', 'span'];
const ALLOWED_ATTR = ['class'];

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, { 
    ALLOWED_TAGS, 
    ALLOWED_ATTR 
  });
}
// Common complex words and phrases that may need simplification
const COMPLEX_PATTERNS = [
  /\b(notwithstanding|nevertheless|furthermore|consequently|subsequently|aforementioned|hereinafter|whereas|whereby|thereof|therein|heretofore|henceforth)\b/gi,
  /\b\w{15,}\b/g, // Very long words
  /[^.!?]*(?:;|:)[^.!?]*/g, // Sentences with semicolons or colons
];

const KEYWORD_PATTERNS = [
  /\b(important|note|warning|caution|key|essential|critical|significant|major|primary|fundamental)\b/gi,
  /\b(step \d+|first|second|third|finally|conclusion|summary|introduction)\b/gi,
];

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}

export function detectComplexity(text: string): boolean {
  // Check for complex patterns
  for (const pattern of COMPLEX_PATTERNS) {
    if (pattern.test(text)) {
      pattern.lastIndex = 0; // Reset regex
      return true;
    }
  }
  
  // Check average word length
  const words = text.split(/\s+/).filter(w => w.length > 0);
  const avgWordLength = words.reduce((sum, w) => sum + w.length, 0) / words.length;
  if (avgWordLength > 7) return true;
  
  // Check sentence length
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const avgSentenceLength = words.length / sentences.length;
  if (avgSentenceLength > 25) return true;
  
  return false;
}

export function extractKeywords(text: string): string[] {
  const keywords: string[] = [];
  
  for (const pattern of KEYWORD_PATTERNS) {
    const matches = text.match(pattern);
    if (matches) {
      keywords.push(...matches.map(m => m.toLowerCase()));
    }
  }
  
  return [...new Set(keywords)];
}

export function chunkText(text: string): TextChunk[] {
  if (!text.trim()) return [];
  
  // Preserve intentional single newlines for poems, PDFs, and copied text while
  // still using blank lines as paragraph/chunk boundaries.
  const cleanedText = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^\s*[)\]]\s*:\s*/gm, '')
    .replace(/^\s*,\s+/gm, '')
    .replace(/^\s*[.!?]\s*/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
  
  const chunks: TextChunk[] = [];
  
  // Split by paragraph breaks (double newlines or blank lines)
  const paragraphs = cleanedText.split(/\n\s*\n+/).filter(p => p.trim());
  
  for (const paragraph of paragraphs) {
    // Clean up horizontal whitespace, but keep single newlines visible in the reader.
    const trimmedParagraph = paragraph
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    
    // Short paragraphs ("Yes.", "Chapter 2", a list item) are part of the text and stay.
    if (!trimmedParagraph) continue;
    
    const isComplex = detectComplexity(trimmedParagraph);
    
    // Only split complex AND very long paragraphs
    // Never split paragraphs containing LaTeX — periods inside math would break it.
    const containsMath = /\$|\\\(|\\\[/.test(trimmedParagraph);
    if (isComplex && trimmedParagraph.length > 400 && !containsMath) {
      // Every word is kept: text after the last full stop is its own piece, and a
      // very short sentence joins the one before it instead of being dropped.
      const sentences: string[] = [];
      for (const sentence of trimmedParagraph.match(/[^.!?]+(?:[.!?]+|$)/g) || [trimmedParagraph]) {
        const trimmedSentence = sentence.trim();
        if (!trimmedSentence) continue;
        if (trimmedSentence.length <= 10 && sentences.length) sentences[sentences.length - 1] += ' ' + trimmedSentence;
        else sentences.push(trimmedSentence);
      }
      for (const trimmedSentence of sentences) {
        chunks.push({
          id: generateId(),
          content: trimmedSentence,
          isComplex: detectComplexity(trimmedSentence),
          keywords: extractKeywords(trimmedSentence),
        });
      }
    } else {
      chunks.push({
        id: generateId(),
        content: trimmedParagraph,
        isComplex,
        keywords: extractKeywords(trimmedParagraph),
      });
    }
  }
  
  // Comments refer to chunk IDs, so the same document must recreate the same IDs.
  return chunks.map((chunk, index) => {
    let hash = 2166136261;
    for (let i = 0; i < chunk.content.length; i++) {
      hash = Math.imul(hash ^ chunk.content.charCodeAt(i), 16777619);
    }
    return { ...chunk, id: `chunk-${index}-${(hash >>> 0).toString(36)}` };
  });
}

// Older sessions used random chunk IDs. Recover those comments from their saved excerpt.
export function restoreSessionAnnotations(annotations: Annotation[], chunks: TextChunk[]): Annotation[] {
  const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
  return annotations.map(annotation => {
    if (chunks.some(chunk => chunk.id === annotation.chunkId)) return annotation;
    // Same paragraph at a new position (paragraphs were added or removed before it): the
    // content part of the ID still matches. Of identical paragraphs, the nearest one wins.
    const parts = /^chunk-(\d+)-([0-9a-z]+)$/.exec(annotation.chunkId);
    if (parts) {
      const oldIndex = Number(parts[1]);
      const sameContent = chunks
        .map((chunk, index) => ({ chunk, index }))
        .filter(({ chunk }) => chunk.id.endsWith(`-${parts[2]}`) && /^chunk-\d+-/.test(chunk.id))
        .sort((a, b) => Math.abs(a.index - oldIndex) - Math.abs(b.index - oldIndex))[0];
      if (sameContent) return { ...annotation, chunkId: sameContent.chunk.id };
    }
    const excerpt = normalize(annotation.highlightedText);
    if (!excerpt) return annotation;
    const chunk = chunks.find(candidate => normalize(candidate.content).includes(excerpt));
    return chunk ? { ...annotation, chunkId: chunk.id } : annotation;
  });
}

export function simplifyText(text: string): string {
  let simplified = text;
  
  // Replace complex words with simpler alternatives
  const replacements: [RegExp, string][] = [
    [/\bnotwithstanding\b/gi, 'despite'],
    [/\bnevertheless\b/gi, 'however'],
    [/\bfurthermore\b/gi, 'also'],
    [/\bconsequently\b/gi, 'so'],
    [/\bsubsequently\b/gi, 'then'],
    [/\baforementioned\b/gi, 'mentioned before'],
    [/\bhereinafter\b/gi, 'from now on'],
    [/\bwhereas\b/gi, 'while'],
    [/\bwhereby\b/gi, 'by which'],
    [/\bthereof\b/gi, 'of that'],
    [/\btherein\b/gi, 'in that'],
    [/\bheretofore\b/gi, 'until now'],
    [/\bhenceforth\b/gi, 'from now on'],
    [/\butilize\b/gi, 'use'],
    [/\bfacilitate\b/gi, 'help'],
    [/\bcommence\b/gi, 'start'],
    [/\bterminate\b/gi, 'end'],
    [/\bascertain\b/gi, 'find out'],
    [/\bendeavor\b/gi, 'try'],
    [/\bprocure\b/gi, 'get'],
    [/\bin order to\b/gi, 'to'],
    [/\bdue to the fact that\b/gi, 'because'],
    [/\bat this point in time\b/gi, 'now'],
    [/\bin the event that\b/gi, 'if'],
    [/\bprior to\b/gi, 'before'],
  ];
  
  for (const [pattern, replacement] of replacements) {
    simplified = simplified.replace(pattern, replacement);
  }
  
  // Break long sentences at semicolons
  simplified = simplified.replace(/;/g, '.');
  
  return simplified;
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Turns a paragraph of plain text into the HTML the reader shows. The text itself is always
 * escaped, so characters such as < and & are shown as written and never read as markup;
 * highlights, key words and bionic bolding are placed by position in the original text.
 */
export function renderChunkHtml(
  text: string,
  options: { highlights?: string[]; keywords?: string[]; bionic?: boolean } = {},
): string {
  const HIGHLIGHT = 1, KEYWORD = 2, PROTECTED = 4;
  const flags = new Uint8Array(text.length);
  // Formula placeholders are left exactly as they are.
  for (const m of text.matchAll(/\uE000\d+\uE001/g)) flags.fill(PROTECTED, m.index, m.index! + m[0].length);
  const markAll = (pattern: RegExp, flag: number) => {
    for (const m of text.matchAll(pattern)) {
      if (!m[0]) continue;
      const start = m.index!, end = start + m[0].length;
      let isProtected = false;
      for (let i = start; i < end; i++) if (flags[i] & PROTECTED) { isProtected = true; break; }
      if (!isProtected) for (let i = start; i < end; i++) flags[i] |= flag;
    }
  };
  for (const highlight of options.highlights ?? []) {
    const term = highlight?.trim();
    if (term) markAll(new RegExp(escapeRegex(term), 'gi'), HIGHLIGHT);
  }
  for (const keyword of options.keywords ?? []) {
    if (keyword?.trim()) markAll(new RegExp(`\\b${escapeRegex(keyword.trim())}\\b`, 'gi'), KEYWORD);
  }
  const body = (piece: string) => !options.bionic ? escapeHtml(piece) : piece.replace(/[a-zA-Z]+|[^a-zA-Z]+/g, token => {
    if (!/^[a-zA-Z]{2,}$/.test(token)) return escapeHtml(token);
    const boldLength = Math.ceil(token.length / 2);
    return `<strong class="bionic-bold">${token.slice(0, boldLength)}</strong>${token.slice(boldLength)}`;
  });
  let html = '';
  for (let start = 0; start < text.length;) {
    let end = start + 1;
    while (end < text.length && flags[end] === flags[start]) end++;
    const piece = text.slice(start, end);
    let part = flags[start] & PROTECTED ? piece : body(piece);
    if (flags[start] & KEYWORD) part = `<span class="keyword-highlight">${part}</span>`;
    if (flags[start] & HIGHLIGHT) part = `<mark class="user-highlight">${part}</mark>`;
    html += part;
    start = end;
  }
  return html;
}

