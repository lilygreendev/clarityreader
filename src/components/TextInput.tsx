import { useState, useEffect, memo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { FileText, Trash2, Link, Loader2 } from 'lucide-react';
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
      const { data, error } = await supabase.functions.invoke('extract-url', {
        body: { url: finalUrl }
      });

      if (error) throw error;
      
      if (data.text) {
        setText(data.text);
        setUrl('');
        toast.success('Content extracted successfully');
      } else {
        throw new Error('No content extracted');
      }
    } catch (err) {
      console.error('URL extraction error:', err);
      toast.error('Failed to extract content from URL');
    } finally {
      setIsLoadingUrl(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-xs">Input Text</h3>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSampleText}
            className="h-5 px-1.5 text-[10px]"
          >
            <FileText className="w-2.5 h-2.5 mr-0.5" />
            Sample
          </Button>
          {hasContent && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="h-5 px-1.5 text-[10px] text-destructive hover:text-destructive"
            >
              <Trash2 className="w-2.5 h-2.5 mr-0.5" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* URL Input */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Link className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste article URL..."
            className="h-8 text-xs pl-7"
            onKeyDown={(e) => e.key === 'Enter' && handleUrlExtract()}
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleUrlExtract}
          disabled={isLoadingUrl || !url.trim()}
          className="h-8 px-2 text-xs"
        >
          {isLoadingUrl ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            'Import'
          )}
        </Button>
      </div>

      <FileUpload onTextExtracted={handleFileExtracted} />
      
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste or type text here..."
        className="resize-none text-sm leading-relaxed h-24"
      />
    </div>
  );
});
