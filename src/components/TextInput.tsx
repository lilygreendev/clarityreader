import { useState, useEffect, useRef, memo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { FileText, Trash2, Link, Loader2, BookOpen } from 'lucide-react';
import { FileUpload, ImportInfo } from './FileUpload';
import { readFunctionError } from '@/lib/functionError';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
interface TextInputProps {
  onSubmit: (text: string) => void;
  onClear: () => void;
  hasContent: boolean;
  value: string;
  onChange: (text: string) => void;
  /** Sample, file and link imports; replaces whatever the reader shows. */
  onImport?: (text: string, info?: ImportInfo) => void;
  onFindBook?: () => void;
}
const LINK_FAILED = 'This page could not be opened. Check the link and your connection, or copy the text and paste it instead.';
const SAMPLE_TEXT = `Reading should be accessible to everyone, regardless of their learning differences or native language.

Traditional text formats often create barriers for dyslexic readers, elderly individuals, and those learning a new language.

Dense paragraphs and complex sentence structures can significantly impede comprehension. Many readers find themselves re-reading passages multiple times.

Accessible reading technology aims to transform text presentation. By highlighting key terms and offering instant definitions, we make content more approachable.`;
export const TextInput = memo(function TextInput({
  onSubmit,
  onClear,
  hasContent,
  value: text,
  onChange: setText,
  onImport,
  onFindBook
}: TextInputProps) {
  const importText: (text: string, info?: ImportInfo) => void = onImport ?? setText;
  const [url, setUrl] = useState('');
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      onSubmit(text);
    }, 500);
    return () => clearTimeout(timer);
  }, [text, onSubmit]);
  const handleSampleText = () => {
    importText(SAMPLE_TEXT);
  };
  const handleClear = () => {
    setText('');
    setUrl('');
    onClear();
  };
  const handleFileExtracted = (extractedText: string, _fileName: string, info?: ImportInfo) => {
    importText(extractedText, info);
  };
  // Each link import gets a number; Cancel makes the one in flight stale.
  const urlRun = useRef(0);
  const cancelUrl = () => {
    urlRun.current++;
    setIsLoadingUrl(false);
    toast.info('Import cancelled. Your text is unchanged.');
  };
  const handleUrlExtract = async () => {
    if (!url.trim()) return;

    // Basic URL validation
    let finalUrl = url.trim();
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      finalUrl = 'https://' + finalUrl;
    }
    const run = ++urlRun.current;
    const stale = () => urlRun.current !== run;
    setIsLoadingUrl(true);
    try {
      const { data, error } = await supabase.functions.invoke('extract-url', { body: { url: finalUrl } });
      if (stale()) return;
      if (error) {
        const { status, message } = await readFunctionError(error);
        if (stale()) return;
        // Only the server's own plain explanations are shown; never a raw library error.
        throw new Error((status && status < 500 && message) || LINK_FAILED);
      }
      if (data?.text) {
        toast.success('Page opened');
        importText(data.text);
        setUrl('');
      } else {
        throw new Error(LINK_FAILED);
      }
    } catch (err: any) {
      if (stale()) return;
      console.error('URL extraction error:', err?.name);
      toast.error(err instanceof Error && err.message && !/non-2xx|Failed to (fetch|send)/i.test(err.message) ? err.message : LINK_FAILED, {
        duration: 10000,
        action: { label: 'Try again', onClick: () => { void handleUrlExtract(); } },
      });
    } finally {
      if (!stale()) setIsLoadingUrl(false);
    }
  };
  return <div className="space-y-3">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-1 h-4 bg-primary rounded-full" />
          <h3 className="font-semibold text-sm">Add Content</h3>
        </div>
        {hasContent && <Button variant="ghost" size="sm" onClick={handleClear} className="min-h-11 px-3 text-xs text-destructive hover:text-destructive">
            <Trash2 className="w-3 h-3 mr-1" />
            Clear
          </Button>}
      </div>

      {/* Prominent File Upload */}
      <div className="p-4 border-solid border-primary/30 rounded-xl bg-primary/5 hover:bg-primary/10 hover:border-primary/50 transition-all border">
        <FileUpload onTextExtracted={handleFileExtracted} />
        {onFindBook && <Button variant="outline" size="sm" onClick={onFindBook} className="w-full min-h-11 mt-2 text-xs">
            <BookOpen aria-hidden="true" className="w-3 h-3 mr-1.5" />
            Find a book
          </Button>}
      </div>

      {/* URL Input Card */}
      <div className="p-3 bg-muted/30 rounded-lg border border-border space-y-2">
        <label htmlFor="import-link" className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
          <Link aria-hidden="true" className="w-3 h-3" />
          Import from URL
        </label>
        <div className="flex gap-2">
          <Input id="import-link" type="url" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste article URL..." className="h-11 text-sm" onKeyDown={e => e.key === 'Enter' && handleUrlExtract()} />
          {isLoadingUrl
            ? <Button size="sm" variant="outline" onClick={cancelUrl} className="h-11 px-3">
                <Loader2 aria-hidden="true" className="w-4 h-4 mr-1.5 animate-spin" />Cancel
              </Button>
            : <Button size="sm" onClick={handleUrlExtract} disabled={!url.trim()} className="h-11 px-4">Import</Button>}
        </div>
      </div>

      {/* Text Area Card */}
      <div className="p-3 bg-muted/30 rounded-lg border border-border space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="reading-text" className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <FileText aria-hidden="true" className="w-3 h-3" />
            Paste or type text
          </label>
          <Button variant="ghost" size="sm" onClick={handleSampleText} className="min-h-11 px-3 text-xs">
            Try Sample
          </Button>
        </div>
        <Textarea id="reading-text" value={text} onChange={e => setText(e.target.value)} placeholder="Start typing or paste your text here..." aria-label="Reading text" className="resize-y text-sm leading-relaxed min-h-40 bg-background" />
      </div>
    </div>;
});