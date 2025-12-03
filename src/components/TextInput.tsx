import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Trash2 } from 'lucide-react';
import { FileUpload } from './FileUpload';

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

export function TextInput({ onSubmit, onClear, hasContent, initialText }: TextInputProps) {
  const [text, setText] = useState(initialText || '');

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
    onClear();
  };

  const handleFileExtracted = (extractedText: string) => {
    setText(extractedText);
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

      <FileUpload onTextExtracted={handleFileExtracted} />
      
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste or type text here..."
        className="resize-none text-sm leading-relaxed h-24"
      />
    </div>
  );
}
