import { invokeAiText } from '@/lib/requireAuth';
import { lookupDefinition } from '@/lib/freeLookup';
import { useState, memo, useMemo, useId } from 'react';
import { SavedWord } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Search, ChevronDown, GraduationCap, Loader2, BookmarkPlus, Check, CornerDownRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { findSavedWord, parseDefinition } from '@/lib/definition';

interface DictionaryPanelProps {
  savedWords: SavedWord[];
  /** Returns false when the word was already saved. */
  onAddWord: (word: string, definition: string) => boolean | void;
  onRemoveWord: (id: string) => void;
  onRestoreWord?: (entry: SavedWord, index: number) => void;
  onOpenFlashcards: () => void;
  /** Set only while a text the app itself provides is open: its edition name and paragraph ids. */
  linkTarget?: { edition: string; paragraphIds: Set<string> } | null;
  onGoToParagraph?: (chunkId: string) => void;
}

type Lookup =
  | { status: 'idle' }
  | { status: 'loading'; term: string }
  | { status: 'found'; word: string; definition: string }
  | { status: 'missing'; term: string; signedIn: boolean }
  | { status: 'error'; term: string };

/** Pronunciation, then part of speech and definition. The word itself is shown once, by the caller. */
function DefinitionBody({ definition }: { definition: string }) {
  const parsed = useMemo(() => parseDefinition(definition), [definition]);
  if (!parsed.pronunciation && parsed.senses.length === 0 && parsed.examples.length === 0 && parsed.notes.length === 0) {
    return <p className="text-sm text-muted-foreground">No definition was saved for this word.</p>;
  }
  return (
    <div className="space-y-2 text-sm">
      {parsed.pronunciation && (
        <p><span className="sr-only">Pronunciation: </span><span data-testid="pronunciation">{parsed.pronunciation}</span></p>
      )}
      {parsed.senses.length > 0 && (
        <ul className="space-y-1.5">
          {parsed.senses.map((sense, i) => (
            <li key={i}>
              {sense.partOfSpeech && <span className="italic text-muted-foreground" data-testid="part-of-speech">{sense.partOfSpeech} </span>}
              <span>{sense.text}</span>
            </li>
          ))}
        </ul>
      )}
      {parsed.examples.map((example, i) => (
        <p key={i} className="text-muted-foreground">Example: {example}</p>
      ))}
      {parsed.notes.map((note, i) => (
        <p key={i}><span className="font-medium">{note.label}: </span>{note.text}</p>
      ))}
    </div>
  );
}

const WordItem = memo(function WordItem({ item, onRemove, onGoToParagraph }: { item: SavedWord; onRemove: () => void; onGoToParagraph?: () => void }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const panelId = useId();

  return (
    <li>
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="flex-1 min-w-0 min-h-11 flex items-center gap-2 text-left rounded-sm hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown className={cn('w-4 h-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', !isExpanded && '-rotate-90')} aria-hidden="true" />
          <span className="font-medium text-sm break-words min-w-0">{item.word}</span>
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${item.word} from saved words`}
          title="Remove"
          className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      {isExpanded && (
        <div id={panelId} className="pl-6 pb-3 space-y-2">
          <DefinitionBody definition={item.definition} />
          {onGoToParagraph && (
            <Button variant="outline" onClick={onGoToParagraph} className="min-h-11 gap-2 text-sm">
              <CornerDownRight className="w-4 h-4" aria-hidden="true" />
              Go to its paragraph
            </Button>
          )}
        </div>
      )}
    </li>
  );
});

export const DictionaryPanel = memo(function DictionaryPanel({
  savedWords,
  onAddWord,
  onRemoveWord,
  onRestoreWord,
  onOpenFlashcards,
  linkTarget,
  onGoToParagraph,
}: DictionaryPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [newWord, setNewWord] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' });

  const filteredWords = savedWords.filter(w => w.word.toLowerCase().includes(searchTerm.toLowerCase()));
  const term = newWord.trim();
  const isLookingUp = lookup.status === 'loading';
  const alreadySaved = lookup.status === 'found' ? findSavedWord(savedWords, lookup.word) : undefined;

  // Looking up only shows the definition. Nothing is saved until "Save word" is pressed.
  const handleLookup = async () => {
    if (!term || isLookingUp) return;
    const saved = findSavedWord(savedWords, term);
    if (saved) {
      setLookup({ status: 'found', word: saved.word, definition: saved.definition });
      return;
    }
    setLookup({ status: 'loading', term });
    let failed = false;
    try {
      let result = await lookupDefinition(term).catch(() => { failed = true; return null; });
      let signedIn = false;
      if (!result) {
        const { data: s } = await supabase.auth.getSession();
        signedIn = !!s.session;
        if (signedIn) result = await invokeAiText(term, 'define', 'AI dictionary lookup');
      }
      if (!result) {
        setLookup(failed && !signedIn ? { status: 'error', term } : { status: 'missing', term, signedIn });
        return;
      }
      setLookup({ status: 'found', word: parseDefinition(result).word || term, definition: result });
    } catch {
      setLookup({ status: 'error', term });
    }
  };

  const handleSave = () => {
    if (lookup.status !== 'found') return;
    const added = onAddWord(lookup.word, lookup.definition);
    if (added === false) toast('That word is already in your saved words.');
    else setNewWord('');
  };

  const handleRemove = (item: SavedWord) => {
    const index = savedWords.findIndex(w => w.id === item.id);
    onRemoveWord(item.id);
    toast(`Removed “${item.word}”`, onRestoreWord ? { action: { label: 'Undo', onClick: () => onRestoreWord(item, index) } } : undefined);
  };

  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold">Words</h2>

      {/* Look up */}
      <section className="space-y-2">
        <label id="lookup-label" htmlFor="lookup-word" className="block text-sm font-medium">Look up a word</label>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => { e.preventDefault(); handleLookup(); }}
        >
          <Input
            id="lookup-word"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Type a word"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11 text-sm"
          />
          <Button type="submit" disabled={isLookingUp || !term} className="h-11 px-4 shrink-0 gap-2 text-sm">
            {isLookingUp && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            Look up
          </Button>
        </form>
        <p className="text-sm text-muted-foreground">Looking up sends only this word to a public dictionary. Saved words stay on this device.</p>

        <div role="status" aria-live="polite" data-testid="lookup-result">
          {lookup.status === 'loading' && <p className="text-sm">Looking up “{lookup.term}”…</p>}
          {lookup.status === 'missing' && (
            <p className="text-sm">
              No definition found for “{lookup.term}”. Check the spelling or try the base form of the word.
              {!lookup.signedIn && ' Phrases need the AI lookup, which is available after you sign in.'} Nothing was saved.
            </p>
          )}
          {lookup.status === 'error' && (
            <p className="text-sm">The dictionary could not be reached, so “{lookup.term}” was not looked up or saved. Check your connection and try again.</p>
          )}
          {lookup.status === 'found' && (
            <div className="rounded-lg bg-muted/60 p-3 space-y-3">
              <h3 className="text-base font-semibold break-words" data-testid="lookup-word-title">{lookup.word}</h3>
              <DefinitionBody definition={lookup.definition} />
              <div className="flex flex-wrap items-center gap-2">
                {alreadySaved ? (
                  <p className="min-h-11 inline-flex items-center gap-2 text-sm font-medium">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    Already in your saved words
                  </p>
                ) : (
                  <Button onClick={handleSave} className="min-h-11 gap-2 text-sm">
                    <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                    Save word
                  </Button>
                )}
                <Button variant="outline" onClick={() => setLookup({ status: 'idle' })} className="min-h-11 text-sm">
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Saved words */}
      <section aria-labelledby="saved-words-heading" className="space-y-2">
        <div className="flex items-center justify-between gap-2 min-h-11 border-b border-muted-foreground/40">
          <h3 id="saved-words-heading" className="text-base font-semibold">
            Saved words <span className="font-normal text-muted-foreground">({savedWords.length})</span>
          </h3>
          {savedWords.length > 0 && (
            <Button variant="outline" onClick={onOpenFlashcards} className="h-11 gap-2 text-sm">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              Flashcards
            </Button>
          )}
        </div>

        {savedWords.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2">No saved words yet. Look up a word and choose “Save word” to keep it and practise it with flashcards.</p>
        ) : (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Filter saved words"
                placeholder="Filter saved words"
                className="h-11 text-sm pl-9"
              />
            </div>
            {filteredWords.length === 0 ? (
              <p className="text-sm text-muted-foreground py-2">No saved word matches “{searchTerm}”.</p>
            ) : (
              <ul className="divide-y divide-border">
                {filteredWords.map((item) => {
                  const linked = item.source && linkTarget && onGoToParagraph
                    && item.source.edition === linkTarget.edition && linkTarget.paragraphIds.has(item.source.chunkId);
                  return (
                    <WordItem
                      key={item.id}
                      item={item}
                      onRemove={() => handleRemove(item)}
                      onGoToParagraph={linked ? () => onGoToParagraph!(item.source!.chunkId) : undefined}
                    />
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
});
