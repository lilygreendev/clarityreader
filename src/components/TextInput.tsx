import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FileText, Trash2 } from 'lucide-react';

interface TextInputProps {
  onSubmit: (text: string) => void;
  onClear: () => void;
  hasContent: boolean;
}

const SAMPLE_TEXT = `The implementation of comprehensive educational reforms necessitates a multifaceted approach that encompasses not only curricular modifications but also pedagogical innovations and infrastructural enhancements.

Furthermore, it is imperative to acknowledge that the efficacy of such initiatives is contingent upon the collaborative engagement of all stakeholders, including educators, administrators, students, and their families.

Notwithstanding the aforementioned challenges, substantial progress has been made in recent years. Research indicates that schools implementing these strategies have demonstrated significant improvements in student outcomes.

In conclusion, while the path forward may present considerable obstacles, the potential benefits of a well-executed educational reform strategy are immeasurable and far-reaching.`;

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
    <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold font-display">Enter Your Text</h2>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSampleText}
            className="text-muted-foreground"
          >
            <FileText className="w-4 h-4 mr-2" />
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
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear
            </Button>
          )}
        </div>
      </div>
      
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste or type any text here to make it easier to read..."
        className="min-h-[200px] resize-none font-reading text-base leading-relaxed"
      />
      
      <Button
        onClick={handleSubmit}
        disabled={!text.trim()}
        className="w-full"
        size="lg"
      >
        Process Text
      </Button>
    </div>
  );
}
