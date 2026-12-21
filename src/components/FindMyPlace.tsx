import { useId, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MIN_PLACE_QUERY, PlaceMatch, findPlace } from '@/lib/passage';

interface FindMyPlaceProps {
  paragraphs: { id: string; text: string }[];
  /** Number of the first paragraph shown (a shared passage may start later than 1). */
  firstNumber?: number;
  onGo: (paragraphId: string) => void;
}

const MAX_SHOWN = 12;

/** Looks for a typed phrase in the open text, on this device. The phrase is never stored or sent. */
export function FindMyPlace({ paragraphs, firstNumber = 1, onGo }: FindMyPlaceProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ matches: PlaceMatch[]; tooShort: boolean } | null>(null);
  const inputId = useId();

  const close = () => { setOpen(false); setQuery(''); setResult(null); };
  const number = (m: PlaceMatch) => m.paragraphIndex + firstNumber;
  const go = (m: PlaceMatch) => onGo(m.paragraphId);

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const tooShort = query.replace(/\s/g, '').length < MIN_PLACE_QUERY;
    const matches = tooShort ? [] : findPlace(paragraphs, query);
    setResult({ matches, tooShort });
    if (matches.length === 1) go(matches[0]);
  };

  if (!open) {
    return (
      <Button variant="outline" className="min-h-11" onClick={() => setOpen(true)}>
        <Search aria-hidden="true" className="w-4 h-4 mr-1.5" />
        Find my place
      </Button>
    );
  }

  const matches = result?.matches ?? [];
  return (
    <section aria-label="Find my place" className="w-full rounded-lg border border-border bg-muted/40 p-3 space-y-3 text-sm">
      <form onSubmit={search} className="space-y-2">
        <label htmlFor={inputId} className="font-medium block">A few words you remember from this text</label>
        <div className="flex flex-wrap gap-2">
          <Input id={inputId} autoFocus autoComplete="off" spellCheck={false} maxLength={200} value={query}
            onChange={e => { setQuery(e.target.value); setResult(null); }} className="h-11 text-base flex-1 min-w-[10rem]" />
          <Button type="submit" className="min-h-11">Find</Button>
          <Button type="button" variant="ghost" className="min-h-11" onClick={close}>
            <X aria-hidden="true" className="w-4 h-4 mr-1.5" />Close
          </Button>
        </div>
        <p className="text-muted-foreground">Checked on this device only. Your words are not saved or sent anywhere.</p>
      </form>

      <div role="status" aria-live="polite" className="space-y-2">
        {result?.tooShort && <p>Type at least {MIN_PLACE_QUERY} letters.</p>}
        {result && !result.tooShort && matches.length === 0 && (
          <p>
            Those words are not in this text. Try fewer words, or check that this is the same edition as your copy.
            Page numbers differ between editions, so they can’t be used to find a place here.
          </p>
        )}
        {matches.length === 1 && <p>Found in paragraph {number(matches[0])}.</p>}
        {matches.length > 1 && <p>Found in {matches.length} places. Choose the one you mean.</p>}
      </div>

      {matches.length > 1 && (
        <ul className="space-y-2">
          {matches.slice(0, MAX_SHOWN).map((m, i) => (
            <li key={`${m.paragraphId}-${m.start}`}>
              <button type="button" onClick={() => go(m)}
                className="w-full text-left rounded-md border border-border bg-background p-2 min-h-11 hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                <span className="block text-muted-foreground">Place {i + 1}, paragraph {number(m)}</span>
                <span className="whitespace-pre-wrap">{m.before}<mark className="bg-primary/25 text-foreground rounded-sm">{m.match}</mark>{m.after}</span>
              </button>
            </li>
          ))}
          {matches.length > MAX_SHOWN && <li className="text-muted-foreground">And {matches.length - MAX_SHOWN} more. Add a word to narrow it down.</li>}
        </ul>
      )}
    </section>
  );
}
