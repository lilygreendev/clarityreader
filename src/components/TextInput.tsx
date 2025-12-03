import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Trash2, ArrowRight } from 'lucide-react';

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

  const handleSubmit = () => {
    if (text.trim()) {
      onSubmit(text);
    }
  };

  const handleSampleText = () => {
    setText(SAMPLE_TEXT);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold font-display">Input Text</h2>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSampleText}
            className="text-muted-foreground h-8 px-2"
          >
            <FileText className="w-4 h-4 mr-1" />
            Sample
          </Button>
          {hasContent && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setText('');
                onClear();
              }}
              className="text-destructive hover:text-destructive h-8 px-2"
            >
              <Trash2 className="w-4 h-4 mr-1" />
              Clear
            </Button>
          )}
        </div>
      </div>
      
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste or type any text here to make it easier to read..."
        className="flex-1 resize-none font-reading text-base leading-relaxed min-h-[200px]"
      />
      
      <Button
        onClick={handleSubmit}
        disabled={!text.trim()}
        className="w-full mt-4"
        size="lg"
      >
        Process Text
        <ArrowRight className="w-4 h-4 ml-2" />
      </Button>
    </div>
  );
}
