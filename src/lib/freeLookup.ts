import { supabase } from '@/integrations/supabase/client';

/** Translate directly in the browser via Google's free endpoint; falls back to the server function. */
export async function translateText(text: string, targetLang: string, sourceLang = 'auto'): Promise<string> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    if (url.length < 8000) {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const out = (data?.[0] || []).map((s: any) => s?.[0] || '').join('');
        if (out) return out;
      }
    }
  } catch { /* fall through */ }
  const { data, error } = await supabase.functions.invoke('translate', { body: { text, targetLang } });
  if (error) throw error;
  return data.result;
}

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
