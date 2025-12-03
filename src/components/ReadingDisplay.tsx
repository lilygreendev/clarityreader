import { useState, useCallback, useEffect } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData } from '@/types/reading';
import { simplifyText, highlightKeywords } from '@/utils/textProcessor';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import { Button } from './ui/button';
import { useSpeech } from '@/hooks/useSpeech';

interface ReadingDisplayProps {
  chunks: TextChunk[];
  settings: ReadingSettings;
}

export function ReadingDisplay({ chunks, settings }: ReadingDisplayProps) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);
  const { isSpeaking, toggle, stop } = useSpeech();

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

  // Stop speech when chunks change
  useEffect(() => {
    stop();
  }, [chunks, stop]);

  const getDisplayContent = (chunk: TextChunk) => {
    let content = settings.isSimplified 
      ? (chunk.simplifiedContent || simplifyText(chunk.content))
      : chunk.content;
    
    if (chunk.keywords.length > 0) {
      content = highlightKeywords(content, chunk.keywords);
    }
    
    return content;
  };

  const getPlainText = () => {
    return chunks.map(chunk => 
      settings.isSimplified 
        ? (chunk.simplifiedContent || simplifyText(chunk.content))
        : chunk.content
    ).join(' ');
  };

  if (chunks.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Reading View</h2>
          <p className="text-sm text-muted-foreground">Select any text for translation, definitions, or simplified explanations</p>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground/60">Enter text on the left to begin reading</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold">Reading View</h2>
          <p className="text-sm text-muted-foreground">Select any text for translation, definitions, or simplified explanations</p>
        </div>
        <Button
          variant={isSpeaking ? "default" : "outline"}
          size="sm"
          onClick={() => toggle(getPlainText())}
          className="shrink-0"
        >
          {isSpeaking ? (
            <>
              <VolumeX className="w-4 h-4 mr-2" />
              Stop
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 mr-2" />
              Listen
            </>
          )}
        </Button>
      </div>

      <div 
        className="flex-1 overflow-y-auto pr-2"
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
            className={`reading-chunk ${chunk.isComplex ? 'complex' : ''}`}
            style={{ animationDelay: `${index * 30}ms` }}
          >
            {chunk.isComplex && (
              <div className="flex items-center gap-2 mb-2 text-xs text-amber-600">
                <AlertTriangle className="w-3 h-3" />
                <span>Complex section</span>
              </div>
            )}
            <p dangerouslySetInnerHTML={{ __html: getDisplayContent(chunk) }} />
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
