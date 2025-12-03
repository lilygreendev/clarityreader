import { useState, useEffect, useCallback } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData } from '@/types/reading';
import { simplifyText, highlightKeywords } from '@/utils/textProcessor';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Info } from 'lucide-react';

interface ReadingDisplayProps {
  chunks: TextChunk[];
  settings: ReadingSettings;
}

export function ReadingDisplay({ chunks, settings }: ReadingDisplayProps) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);

  const handleMouseUp = useCallback(() => {
    const selectedText = window.getSelection()?.toString().trim();
    
    if (selectedText && selectedText.length > 1) {
      const range = window.getSelection()?.getRangeAt(0);
      if (range) {
        const rect = range.getBoundingClientRect();
        setSelection({
          text: selectedText,
          x: rect.left + rect.width / 2,
          y: rect.bottom,
        });
      }
    }
  }, []);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (!target.closest('.selection-popup')) {
      setSelection(null);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [handleClickOutside]);

  const getDisplayContent = (chunk: TextChunk) => {
    let content = settings.isSimplified 
      ? (chunk.simplifiedContent || simplifyText(chunk.content))
      : chunk.content;
    
    // Apply keyword highlighting
    if (chunk.keywords.length > 0) {
      content = highlightKeywords(content, chunk.keywords);
    }
    
    return content;
  };

  if (chunks.length === 0) {
    return (
      <div className="bg-card rounded-2xl border border-border p-12 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-muted flex items-center justify-center">
          <Info className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold mb-2 font-display">No Text Yet</h3>
        <p className="text-muted-foreground font-reading">
          Enter some text on the left to see it formatted for easier reading.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold font-display">Reading View</h2>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>{chunks.length} section{chunks.length !== 1 ? 's' : ''}</span>
        </div>
      </div>

      <div 
        className="space-y-4"
        onMouseUp={handleMouseUp}
        style={{
          fontSize: `${settings.fontSize}px`,
          letterSpacing: `${settings.letterSpacing}em`,
          lineHeight: settings.lineHeight,
        }}
      >
        {chunks.map((chunk, index) => (
          <div
            key={chunk.id}
            className={`text-chunk relative ${chunk.isComplex ? 'border-l-highlight-complex' : ''}`}
            style={{
              animationDelay: `${index * 50}ms`,
            }}
          >
            {chunk.isComplex && (
              <div className="flex items-center gap-2 mb-3 text-sm text-destructive/80">
                <AlertTriangle className="w-4 h-4" />
                <span>Complex section - consider using Simplify</span>
              </div>
            )}
            <p 
              className="font-reading"
              dangerouslySetInnerHTML={{ __html: getDisplayContent(chunk) }}
            />
          </div>
        ))}
      </div>

      {selection && (
        <SelectionPopup
          data={selection}
          onClose={() => setSelection(null)}
        />
      )}
    </div>
  );
}
