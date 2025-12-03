import { useState, useCallback, useEffect, useRef, memo, useMemo } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData } from '@/types/reading';
import { highlightKeywords } from '@/utils/textProcessor';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Volume2, VolumeX, BookmarkPlus, Bookmark as BookmarkIcon, Sparkles, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { useSpeech } from '@/hooks/useSpeech';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface ReadingDisplayProps {
  chunks: TextChunk[];
  settings: ReadingSettings;
  bookmarks: string[]; // Array of bookmarked chunk IDs
  onToggleBookmark: (chunkId: string, text: string) => void;
}

// Memoized chunk component for performance
const ChunkItem = memo(function ChunkItem({
  chunk,
  settings,
  isBookmarked,
  simplifiedContent,
  isSimplifying,
  onSimplify,
  onBookmark,
}: {
  chunk: TextChunk;
  settings: ReadingSettings;
  isBookmarked: boolean;
  simplifiedContent?: string;
  isSimplifying: boolean;
  onSimplify: () => void;
  onBookmark: () => void;
}) {
  const displayContent = useMemo(() => {
    let content = simplifiedContent || chunk.content;
    if (settings.highlightKeywords && chunk.keywords.length > 0) {
      content = highlightKeywords(content, chunk.keywords);
    }
    return content;
  }, [chunk, settings.highlightKeywords, simplifiedContent]);

  return (
    <div className={`reading-chunk group relative ${chunk.isComplex ? 'complex' : ''} ${simplifiedContent ? 'simplified' : ''}`}>
      {chunk.isComplex && !simplifiedContent && (
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-amber-600">
          <AlertTriangle className="w-3 h-3" />
          <span>Complex section</span>
        </div>
      )}
      {simplifiedContent && (
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-primary">
          <Sparkles className="w-3 h-3" />
          <span>Simplified</span>
        </div>
      )}
      <div className="flex gap-2">
        <p className="flex-1" dangerouslySetInnerHTML={{ __html: displayContent }} />
        <div className="flex flex-col gap-1 shrink-0">
          <button
            onClick={onSimplify}
            disabled={isSimplifying}
            className={`opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-primary/10 ${
              simplifiedContent ? 'opacity-100 text-primary bg-primary/10' : ''
            }`}
            title={simplifiedContent ? 'Show original' : 'Simplify text'}
          >
            {isSimplifying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={onBookmark}
            className={`opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-muted ${
              isBookmarked ? 'opacity-100 text-primary' : ''
            }`}
            title={isBookmarked ? 'Remove bookmark' : 'Add bookmark'}
          >
            {isBookmarked ? (
              <BookmarkIcon className="w-4 h-4 fill-current" />
            ) : (
              <BookmarkPlus className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
});

export const ReadingDisplay = memo(function ReadingDisplay({ 
  chunks, 
  settings, 
  bookmarks,
  onToggleBookmark,
}: ReadingDisplayProps) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);
  const [simplifiedChunks, setSimplifiedChunks] = useState<Record<string, string>>({});
  const [simplifyingChunk, setSimplifyingChunk] = useState<string | null>(null);
  const { isSpeaking, toggle, stop } = useSpeech();
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseUp = useCallback(() => {
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim();
    
    if (selectedText && selectedText.length > 1) {
      const range = sel?.getRangeAt(0);
      if (range) {
        // Expand selection to word boundaries
        const startContainer = range.startContainer;
        const endContainer = range.endContainer;
        
        if (startContainer.nodeType === Node.TEXT_NODE && endContainer.nodeType === Node.TEXT_NODE) {
          const text = startContainer.textContent || '';
          const endText = endContainer.textContent || '';
          
          // Find word boundary at start
          let startOffset = range.startOffset;
          while (startOffset > 0 && /\w/.test(text[startOffset - 1])) {
            startOffset--;
          }
          
          // Find word boundary at end
          let endOffset = range.endOffset;
          while (endOffset < endText.length && /\w/.test(endText[endOffset])) {
            endOffset++;
          }
          
          // Update selection to word boundaries
          range.setStart(startContainer, startOffset);
          range.setEnd(endContainer, endOffset);
          
          const expandedText = range.toString().trim();
          const rect = range.getBoundingClientRect();
          
          setSelection({
            text: expandedText || selectedText,
            x: rect.left + rect.width / 2,
            y: rect.bottom,
          });
        } else {
          const rect = range.getBoundingClientRect();
          setSelection({
            text: selectedText,
            x: rect.left + rect.width / 2,
            y: rect.bottom,
          });
        }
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

  useEffect(() => {
    stop();
  }, [chunks, stop]);

  const handleSimplifyChunk = useCallback(async (chunk: TextChunk) => {
    if (simplifiedChunks[chunk.id]) {
      setSimplifiedChunks(prev => {
        const next = { ...prev };
        delete next[chunk.id];
        return next;
      });
      return;
    }

    setSimplifyingChunk(chunk.id);
    try {
      const { data, error } = await supabase.functions.invoke('ai-text', {
        body: { text: chunk.content, action: 'simplify' }
      });

      if (error) throw error;
      
      setSimplifiedChunks(prev => ({
        ...prev,
        [chunk.id]: data.result
      }));
    } catch (err) {
      toast.error('Failed to simplify text');
    } finally {
      setSimplifyingChunk(null);
    }
  }, [simplifiedChunks]);

  const plainText = useMemo(() => {
    return chunks.map(chunk => chunk.content).join(' ');
  }, [chunks]);

  if (chunks.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="mb-3">
          <h2 className="text-base font-semibold">Reading View</h2>
          <p className="text-xs text-muted-foreground">Select any text for translation, definitions, or simplified explanations</p>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground/60 text-sm">Enter or upload text to begin</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-semibold">Reading View</h2>
          <p className="text-xs text-muted-foreground">Select any text for translation, definitions, or simplified explanations</p>
        </div>
        <Button
          variant={isSpeaking ? "default" : "outline"}
          size="sm"
          onClick={() => toggle(plainText, settings.voiceId)}
          className="shrink-0 h-8 text-xs"
        >
          {isSpeaking ? (
            <>
              <VolumeX className="w-3.5 h-3.5 mr-1" />
              Stop
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 mr-1" />
              Listen
            </>
          )}
        </Button>
      </div>

      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto pr-2 space-y-3"
        onMouseUp={handleMouseUp}
        style={{
          fontSize: `${settings.fontSize}px`,
          letterSpacing: `${settings.letterSpacing}em`,
          lineHeight: settings.lineHeight,
          wordSpacing: `${settings.wordSpacing || 0.15}em`,
          fontFamily: `'${settings.fontFamily}', sans-serif`,
        }}
      >
        {chunks.map((chunk) => (
          <ChunkItem
            key={chunk.id}
            chunk={chunk}
            settings={settings}
            isBookmarked={bookmarks.includes(chunk.id)}
            simplifiedContent={simplifiedChunks[chunk.id]}
            isSimplifying={simplifyingChunk === chunk.id}
            onSimplify={() => handleSimplifyChunk(chunk)}
            onBookmark={() => onToggleBookmark(chunk.id, chunk.content)}
          />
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
});
