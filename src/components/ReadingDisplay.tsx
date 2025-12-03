import { useState, useCallback } from 'react';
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

  // Add click listener
  useState(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  });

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
      <div className="h-full flex items-center justify-center p-12">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-muted/50 flex items-center justify-center">
            <Info className="w-10 h-10 text-muted-foreground/50" />
          </div>
          <h3 className="text-xl font-semibold mb-3 font-display">Reading View</h3>
          <p className="text-muted-foreground font-reading leading-relaxed">
            Select any text for translation, definitions, or simplified explanations
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4 px-2">
        <div>
          <h2 className="text-lg font-semibold font-display">Reading View</h2>
          <p className="text-sm text-muted-foreground">Select any text for translation, definitions, or simplified explanations</p>
        </div>
      </div>

      <div 
        className="flex-1 overflow-y-auto space-y-6 pr-2"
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
            className={`reading-chunk relative animate-fade-in ${chunk.isComplex ? 'complex' : ''}`}
            style={{
              animationDelay: `${index * 30}ms`,
            }}
          >
            {chunk.isComplex && (
              <div className="flex items-center gap-2 mb-3 text-sm text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                <span>Complex section - try selecting text to simplify</span>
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
