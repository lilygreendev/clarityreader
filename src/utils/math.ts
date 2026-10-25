import katex from 'katex';
import 'katex/dist/katex.min.css';


// Matches $$...$$, \[...\], \(...\), and $...$ (inline, non-greedy, not escaped \$).
const MATH_RE = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$])\$(?!\s)((?:\\.|[^$\\])+?)(?<!\s)\$(?!\d)/g;

export function hasMath(text: string): boolean {
  MATH_RE.lastIndex = 0;
  const r = MATH_RE.test(text);
  MATH_RE.lastIndex = 0;
  return r;
}

/** Replace math segments with placeholders so other text processing can't corrupt them. */
export function extractMath(text: string): { text: string; math: string[] } {
  const math: string[] = [];
  const out = text.replace(MATH_RE, (_m, block, bracket, paren, inline) => {
    const display = block !== undefined || bracket !== undefined;
    const src = (block ?? bracket ?? paren ?? inline ?? '').trim();
    let html: string;
    try {
      html = katex.renderToString(src, { displayMode: display, throwOnError: false, trust: false, strict: 'ignore' });
    } catch {
      html = src.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    }
    math.push(html);
    return `\uE000${math.length - 1}\uE001`;
  });
  return { text: out, math };
}

export function restoreMath(html: string, math: string[]): string {
  if (!math.length) return html;
  return html.replace(/\uE000(\d+)\uE001/g, (_m, i) => math[Number(i)] ?? '');
}

/** Strip math delimiters for speech/plain text use. */
export function mathToPlain(text: string): string {
  return text.replace(MATH_RE, (_m, a, b, c, d) => (a ?? b ?? c ?? d ?? '').trim());
}
