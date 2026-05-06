import { useState, useEffect, memo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { FileText, Trash2, Link, Loader2, Upload } from 'lucide-react';
import { FileUpload } from './FileUpload';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
interface TextInputProps {
  onSubmit: (text: string) => void;
  onClear: () => void;
  hasContent: boolean;
  initialText?: string;
}
const SAMPLE_TEXT = `Reading should be accessible to everyone, regardless of their learning differences or native language.

Traditional text formats often create barriers for dyslexic readers, elderly individuals, and those learning a new language.

Dense paragraphs and complex sentence structures can significantly impede comprehension. Many readers find themselves re-reading passages multiple times.

Accessible reading technology aims to transform text presentation. By highlighting key terms and offering instant definitions, we make content more approachable.`;
export const TextInput = memo(function TextInput({
  onSubmit,
  onClear,
  hasContent,
  initialText
}: TextInputProps) {
  const [text, setText] = useState(initialText || '');
  const [url, setUrl] = useState('');
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  useEffect(() => {
    if (initialText) {
      setText(initialText);
    }
  }, [initialText]);
  useEffect(() => {
    if (!text.trim()) return;
    const timer = setTimeout(() => {
      onSubmit(text);
    }, 500);
    return () => clearTimeout(timer);
  }, [text, onSubmit]);
  const handleSampleText = () => {
    setText(SAMPLE_TEXT);
  };
  const handleClear = () => {
    setText('');
    setUrl('');
    onClear();
  };
  const handleFileExtracted = (extractedText: string) => {
    setText(extractedText);
  };
  const handleUrlExtract = async () => {
    if (!url.trim()) return;

    // Basic URL validation
    let finalUrl = url.trim();
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      finalUrl = 'https://' + finalUrl;
    }
    setIsLoadingUrl(true);
    try {
      const {
        data,
        error
      } = await supabase.functions.invoke('extract-url', {
        body: {
          url: finalUrl
        }
      });
      if (error) {
        // Try to extract the server's error message from the response
        let serverMsg = '';
        if (error instanceof Error && 'context' in error) {
          try {
            const ctx = (error as any).context;
            if (ctx?.body) {
              const reader = ctx.body.getReader?.();
              if (reader) {
                const { value } = await reader.read();
                const text = new TextDecoder().decode(value);
                const parsed = JSON.parse(text);
                serverMsg = parsed.error || '';
              }
            }
          } catch { /* ignore parse errors */ }
        }
        throw new Error(serverMsg || 'Failed to extract content from URL');
      }
      if (data?.text) {
        setText(data.text);
        setUrl('');
        toast.success('Content extracted successfully');
      } else {
        throw new Error('No content extracted');
      }
    } catch (err: any) {
      console.error('URL extraction error:', err);
      toast.error(err?.message || 'Failed to extract content from URL');
    } finally {
      setIsLoadingUrl(false);
    }
  };
  return <div className="space-y-3">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-1 h-4 bg-primary rounded-full" />
          <h3 className="font-semibold text-sm">Add Content</h3>
        </div>
        {hasContent && <Button variant="ghost" size="sm" onClick={handleClear} className="h-7 px-2 text-xs text-destructive hover:text-destructive">
            <Trash2 className="w-3 h-3 mr-1" />
            Clear
          </Button>}
      </div>

      {/* Prominent File Upload */}
      <div className="p-4 border-solid border-primary/30 rounded-xl bg-primary/5 hover:bg-primary/10 hover:border-primary/50 transition-all border">
        <FileUpload onTextExtracted={handleFileExtracted} />
      </div>

      {/* URL Input Card */}
      <div className="p-3 bg-muted/30 rounded-lg border border-border space-y-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
          <Link className="w-3 h-3" />
          Import from URL
        </label>
        <div className="flex gap-2">
          <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste article URL..." className="h-9 text-sm" onKeyDown={e => e.key === 'Enter' && handleUrlExtract()} />
          <Button size="sm" onClick={handleUrlExtract} disabled={isLoadingUrl || !url.trim()} className="h-9 px-4">
            {isLoadingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Import'}
          </Button>
        </div>
      </div>

      {/* Text Area Card */}
      <div className="p-3 bg-muted/30 rounded-lg border border-border space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <FileText className="w-3 h-3" />
            Paste or type text
          </label>
          <Button variant="ghost" size="sm" onClick={handleSampleText} className="h-6 px-2 text-[10px]">
            Try Sample
          </Button>
        </div>
        <Textarea value={text} onChange={e => setText(e.target.value)} placeholder="Start typing or paste your text here..." className="resize-none text-sm leading-relaxed h-28 bg-background" />
      </div>
    </div>;
});