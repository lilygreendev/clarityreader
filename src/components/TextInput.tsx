import { useState, memo, forwardRef, FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { AlertCircle, ArrowRight, BookOpen, FileUp, Link as LinkIcon, Loader2, Sparkles } from 'lucide-react';
import { FileUpload } from './FileUpload';
import { CloudImport } from './CloudImport';
import { supabase } from '@/integrations/supabase/client';
import { DocSource } from '@/lib/readerEntry';
import { cn } from '@/lib/utils';

interface TextInputProps {
  /** The unsaved draft. It is only ever changed by the person typing or by Clear. */
  value: string;
  onChange: (text: string) => void;
  /** Opens the draft in the reader. */
  onStart: () => void;
  /** Opens other text (sample, file, link) in the reader without touching the draft. */
  onOpen: (text: string, source: DocSource, name?: string) => void;
  onClear: () => void;
  /** Set when a reading is already open behind this screen. */
  onBackToReading?: () => void;
  savedCount: number;
  lastSavedLabel?: string;
  onContinue: () => void;
  onShowSaved: () => void;
  /** A real catalog is not available yet, so this stays unset and nothing is drawn. */
  onFindBook?: () => void;
}

const SAMPLE_TEXT = `Reading should be accessible to everyone, regardless of their learning differences or native language.

Traditional text formats often create barriers for dyslexic readers, elderly individuals, and those learning a new language.

Dense paragraphs and complex sentence structures can significantly impede comprehension. Many readers find themselves re-reading passages multiple times.

Accessible reading technology aims to transform text presentation. By highlighting key terms and offering instant definitions, we make content more approachable.`;

const actionClass = 'min-h-11 px-4 text-base gap-2';

export const TextInput = memo(forwardRef<HTMLTextAreaElement, TextInputProps>(function TextInput({
  value, onChange, onStart, onOpen, onClear, onBackToReading, savedCount, lastSavedLabel, onContinue, onShowSaved, onFindBook,
}, ref) {
  const [panel, setPanel] = useState<'file' | 'link' | null>(null);
  const [url, setUrl] = useState('');
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUrlExtract = async (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || isLoadingUrl) return;
    let finalUrl = url.trim();
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) finalUrl = 'https://' + finalUrl;
    setIsLoadingUrl(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke('extract-url', { body: { url: finalUrl } });
      if (fnError) {
        let serverMsg = '';
        try {
          const body = await (fnError as any).context?.json?.();
          serverMsg = body?.error || '';
        } catch { /* keep the general message */ }
        throw new Error(serverMsg || 'That page could not be opened.');
      }
      if (!data?.text) throw new Error('No readable text was found on that page.');
      setUrl('');
      onOpen(data.text, 'link', finalUrl);
    } catch (err: any) {
      setError(`${err?.message || 'That page could not be opened.'} Your text is unchanged. Check the address or paste the text instead.`);
    } finally {
      setIsLoadingUrl(false);
    }
  };

  return (
    <FileUpload onTextExtracted={(text, name) => onOpen(text, 'file', name)} onError={setError}>
      {({ open, isLoading, isDragging }) => (
        <div
          data-tour="text-input"
          className={cn(
            'mx-auto w-full max-w-3xl px-4 sm:px-6 pt-6 sm:pt-10 pb-10 space-y-5 rounded-xl',
            isDragging && 'outline-dashed outline-2 outline-offset-[-6px] outline-foreground',
          )}
        >
          <h2 id="start-heading" tabIndex={-1} className="text-2xl sm:text-3xl font-bold font-display">
            What would you like to read?
          </h2>

          {onBackToReading && (
            <Button variant="outline" onClick={onBackToReading} className={actionClass}>
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              Back to reading
            </Button>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <label htmlFor="reading-text" className="text-base font-semibold">Paste or type text</label>
              <div className="flex items-center gap-2">
                {value && (
                  <Button variant="ghost" onClick={() => { onClear(); setError(null); }} className="min-h-11 px-3 text-sm">
                    Clear
                  </Button>
                )}
                <Button variant="outline" onClick={() => onOpen(SAMPLE_TEXT, 'sample')} className="min-h-11 px-3 text-sm gap-2">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Try a sample
                </Button>
              </div>
            </div>
            <Textarea
              id="reading-text"
              ref={ref}
              rows={8}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              aria-describedby="reading-text-hint"
              className="resize-y text-base leading-relaxed min-h-[9rem] bg-card border-muted-foreground"
            />
            <p id="reading-text-hint" className="text-sm text-muted-foreground">
              {isDragging
                ? 'Drop the file to open it.'
                : 'Your text is kept in this tab while you work, and nothing is sent anywhere until you choose a tool.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button onClick={onStart} disabled={!value.trim()} className={cn(actionClass, 'px-6 font-semibold')}>
              Start reading
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              aria-expanded={panel === 'file'}
              aria-controls="open-file-panel"
              disabled={isLoading}
              onClick={() => { setPanel('file'); open(); }}
              className={actionClass}
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <FileUp className="w-4 h-4" aria-hidden="true" />}
              Open file
            </Button>
            <Button
              variant="outline"
              aria-expanded={panel === 'link'}
              aria-controls="open-link-panel"
              onClick={() => setPanel(panel === 'link' ? null : 'link')}
              className={actionClass}
            >
              <LinkIcon className="w-4 h-4" aria-hidden="true" />
              Open link
            </Button>
            {onFindBook && (
              <Button variant="outline" onClick={onFindBook} className={actionClass}>
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                Find a book
              </Button>
            )}
          </div>

          {isLoading && <p role="status" className="text-sm">Opening your file…</p>}

          {panel === 'file' && (
            <div id="open-file-panel" className="rounded-lg border border-muted-foreground bg-card p-4 space-y-3">
              <p className="text-sm">
                PDF, Word (.docx), EPUB or plain text, up to 10 MB. You can also drop a file anywhere on this screen.
                The file is sent to Clarity Reader’s server to pull out its text.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={open} disabled={isLoading} className="min-h-11 text-sm gap-2">
                  <FileUp className="w-4 h-4" aria-hidden="true" />
                  Choose a file
                </Button>
                <CloudImport onTextExtracted={(text, name) => onOpen(text, 'file', name)} />
              </div>
            </div>
          )}

          {panel === 'link' && (
            <form id="open-link-panel" onSubmit={handleUrlExtract} className="rounded-lg border border-muted-foreground bg-card p-4 space-y-3">
              <label htmlFor="reading-url" className="text-sm font-semibold block">Web page address</label>
              <div className="flex flex-wrap gap-3">
                <Input
                  id="reading-url"
                  autoFocus
                  inputMode="url"
                  autoComplete="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.org/article"
                  aria-describedby="reading-url-hint"
                  className="h-11 text-base flex-1 min-w-[12rem] border-muted-foreground"
                />
                <Button type="submit" disabled={isLoadingUrl || !url.trim()} className="min-h-11 px-5 text-base">
                  {isLoadingUrl ? <><Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />Opening…</> : 'Open'}
                </Button>
              </div>
              <p id="reading-url-hint" className="text-sm text-muted-foreground">
                The address is sent to Clarity Reader’s server, which fetches the page and returns its text.
              </p>
            </form>
          )}

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border-2 border-destructive bg-card p-3 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          {savedCount > 0 && (
            <section aria-labelledby="saved-heading" className="border-t border-border pt-5 space-y-3">
              <h3 id="saved-heading" className="text-base font-semibold">Saved readings</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={onContinue} className={actionClass}>
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  Continue reading
                </Button>
                <Button variant="link" onClick={onShowSaved} className="min-h-11 px-2 text-base text-foreground underline">
                  All saved readings ({savedCount})
                </Button>
              </div>
              {lastSavedLabel && <p className="text-sm text-muted-foreground">Last saved {lastSavedLabel}</p>}
            </section>
          )}
        </div>
      )}
    </FileUpload>
  );
}));
