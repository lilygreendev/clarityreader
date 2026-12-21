import { supabase } from '@/integrations/supabase/client';
import { readFunctionError } from '@/lib/functionError';

export const TRANSLATION_TIMEOUT_MS = 15000;

export type TranslationProblem = 'timeout' | 'busy' | 'offline' | 'failed';

export class TranslationError extends Error {
  constructor(public problem: TranslationProblem) {
    super(problem);
    this.name = 'TranslationError';
  }
}

export const TRANSLATION_PROBLEM_TEXT: Record<TranslationProblem, string> = {
  timeout: 'Translation took too long, so it was stopped. Your text is unchanged.',
  busy: 'Translation is busy right now. Please wait a minute and try again.',
  offline: 'Translation needs an internet connection. Your text is unchanged.',
  failed: 'Translation did not work. Your text is unchanged.',
};

async function translateOnce(text: string, targetLang: string, sourceLang: string, signal: AbortSignal): Promise<string> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    if (url.length < 8000) {
      const res = await fetch(url, { signal });
      if (res.ok) {
        const data = await res.json();
        const out = (data?.[0] || []).map((s: any) => s?.[0] || '').join('');
        if (out) return out;
      }
    }
  } catch { /* fall through to the server */ }
  if (signal.aborted) throw new TranslationError('timeout');
  const { data, error } = await supabase.functions.invoke('translate', { body: { text, targetLang } });
  if (error) {
    const { status } = await readFunctionError(error);
    throw new TranslationError(status === 429 || status === 402 ? 'busy' : 'failed');
  }
  if (!data?.result) throw new TranslationError('failed');
  return data.result;
}

/**
 * Translate directly in the browser via Google's free endpoint; falls back to the server function.
 * Always settles within `timeoutMs`, and fails with a TranslationError that says why.
 */
export async function translateText(text: string, targetLang: string, sourceLang = 'auto', timeoutMs = TRANSLATION_TIMEOUT_MS): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new TranslationError('offline');
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new TranslationError('timeout')); }, timeoutMs);
  });
  try {
    return await Promise.race([translateOnce(text, targetLang, sourceLang, controller.signal), deadline]);
  } catch (err) {
    throw err instanceof TranslationError ? err : new TranslationError('failed');
  } finally {
    clearTimeout(timer);
  }
}

export const translationProblemText = (err: unknown) =>
  TRANSLATION_PROBLEM_TEXT[err instanceof TranslationError ? err.problem : 'failed'];

/** Free dictionary lookup (no account needed). Returns markdown in the app's definition format, or null if not found. */
export async function lookupDefinition(input: string): Promise<string | null> {
  const word = input.trim().toLowerCase();
  if (!word || word.length > 60) return null;
  const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
  if (!res.ok) return null;
  const entries = await res.json();
  if (!Array.isArray(entries) || !entries.length) return null;
  const e = entries[0];
  const lines: string[] = [`**Word**: ${e.word}`];
  const phonetic = e.phonetic || e.phonetics?.find((p: any) => p.text)?.text;
  if (phonetic) lines.push(`**Pronunciation**: ${phonetic}`);
  const examples: string[] = [];
  for (const m of (entries.flatMap((x: any) => x.meanings || []) as any[]).slice(0, 3)) {
    const defs = (m.definitions || []).slice(0, 2);
    defs.forEach((d: any, i: number) => {
      lines.push(`**${m.partOfSpeech}${defs.length > 1 ? ` ${i + 1}` : ''}**: ${d.definition}`);
      if (d.example && examples.length < 2) examples.push(d.example);
    });
  }
  if (examples.length) lines.push(`**Example**: ${examples.join(' / ')}`);
  return lines.join('\n');
}
