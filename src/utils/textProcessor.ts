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
  let cleanedText = text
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
    let trimmedParagraph = paragraph
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    
    // Skip very short chunks
    if (trimmedParagraph.length < 10) continue;
    
    const isComplex = detectComplexity(trimmedParagraph);
    
    // Only split complex AND very long paragraphs
    // Never split paragraphs containing LaTeX — periods inside math would break it.
    const containsMath = /\$|\\\(|\\\[/.test(trimmedParagraph);
    if (isComplex && trimmedParagraph.length > 400 && !containsMath) {
      const sentences = trimmedParagraph.match(/[^.!?]+[.!?]+/g) || [trimmedParagraph];
      
      for (const sentence of sentences) {
        const trimmedSentence = sentence.trim();
        if (trimmedSentence && trimmedSentence.length > 10) {
          chunks.push({
            id: generateId(),
            content: trimmedSentence,
            isComplex: detectComplexity(trimmedSentence),
            keywords: extractKeywords(trimmedSentence),
          });
        }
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

export function highlightKeywords(text: string, keywords: string[]): string {
  let highlighted = text;
  
  for (const keyword of keywords) {
    const regex = new RegExp(`\\b(${keyword})\\b`, 'gi');
    highlighted = highlighted.replace(regex, '<span class="keyword-highlight">$1</span>');
  }
  
  return highlighted;
}

export function applyBionicReading(text: string): string {
  // Split by HTML tags to preserve them
  const parts = text.split(/(<[^>]+>)/);
  
  return parts.map(part => {
    // If it's an HTML tag, leave it as is
    if (part.startsWith('<')) return part;
    
    // Process words
    return part.replace(/\b([a-zA-Z]+)\b/g, (word) => {
      if (word.length <= 1) return word;
      
      const boldLength = Math.ceil(word.length / 2);
      const boldPart = word.slice(0, boldLength);
      const normalPart = word.slice(boldLength);
      
      return `<strong class="bionic-bold">${boldPart}</strong>${normalPart}`;
    });
  }).join('');
}

export function applyUserHighlights(text: string, highlights: string[]): string {
  if (!highlights || highlights.length === 0) return text;
  
  let result = text;
  
  // Sort highlights by length (longest first) to avoid partial matches
  const sortedHighlights = [...highlights].sort((a, b) => b.length - a.length);
  
  for (const highlight of sortedHighlights) {
    if (!highlight || highlight.trim().length === 0) continue;
    
    // Escape special regex characters
    const escaped = highlight.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Match the highlight text (case insensitive) with word boundaries when possible
    const regex = new RegExp(`(${escaped})`, 'gi');
    result = result.replace(regex, '<mark class="user-highlight">$1</mark>');
  }
  
  return result;
}
