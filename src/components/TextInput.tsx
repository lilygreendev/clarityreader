import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Trash2 } from 'lucide-react';

interface TextInputProps {
  onSubmit: (text: string) => void;
  onClear: () => void;
  hasContent: boolean;
}

const SAMPLE_TEXT = `Reading should be accessible to everyone, regardless of their learning differences or native language. However, traditional text formats often create barriers for dyslexic readers, elderly individuals, and those learning a new language.

Dense paragraphs, complex sentence structures and unfamiliar vocabulary can significantly impede comprehension. Many readers find themselves re-reading passages multiple times, which can be frustrating and time-consuming.

Accessible reading technology aims to transform text presentation. By chunking information, highlighting key terms, and offering instant definitions and translations, we can make written content more approachable for everyone.`;

export function TextInput({ onSubmit, onClear, hasContent }: TextInputProps) {
  const [text, setText] = useState('');

  // Auto-submit when text changes (with debounce)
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
    onClear();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold font-display">Input Text</h3>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSampleText}
            className="h-7 px-2 text-xs"
          >
            <FileText className="w-3 h-3 mr-1" />
            Sample
          </Button>
          {hasContent && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="h-7 px-2 text-xs text-destructive hover:text-destructive"
            >
              <Trash2 className="w-3 h-3 mr-1" />
              Clear
            </Button>
          )}
        </div>
      </div>
      
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste or type any text here to make it easier to read..."
        className="resize-none font-reading text-sm leading-relaxed h-32"
      />
    </div>
  );
}
