import { useState, useCallback, useEffect, useRef } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData, Bookmark } from '@/types/reading';
import { highlightKeywords } from '@/utils/textProcessor';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Volume2, VolumeX, BookmarkPlus, Bookmark as BookmarkIcon, Sparkles, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { useSpeech } from '@/hooks/useSpeech';
import { Progress } from './ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface ReadingDisplayProps {
  chunks: TextChunk[];
  settings: ReadingSettings;
  bookmarks?: Bookmark[];
  onAddBookmark?: (chunkId: string, text: string) => void;
  onProgressChange?: (progress: number) => void;
}

export function ReadingDisplay({ 
  chunks, 
  settings, 
  bookmarks = [],
  onAddBookmark,
  onProgressChange 
}: ReadingDisplayProps) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);
  const [progress, setProgress] = useState(0);
  const [simplifiedChunks, setSimplifiedChunks] = useState<Record<string, string>>({});
  const [simplifyingChunk, setSimplifyingChunk] = useState<string | null>(null);
  const { isSpeaking, toggle, stop } = useSpeech();
  const containerRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    stop();
  }, [chunks, stop]);

  const handleScroll = useCallback(() => {
    if (!containerRef.current) return;
    
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const scrollProgress = scrollHeight > clientHeight 
      ? Math.round((scrollTop / (scrollHeight - clientHeight)) * 100)
      : 100;
    
    setProgress(scrollProgress);
    onProgressChange?.(scrollProgress);
  }, [onProgressChange]);

  const handleSimplifyChunk = async (chunk: TextChunk) => {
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
  };

  const getDisplayContent = (chunk: TextChunk) => {
    let content = simplifiedChunks[chunk.id] || chunk.content;
    
    if (settings.highlightKeywords && chunk.keywords.length > 0) {
      content = highlightKeywords(content, chunk.keywords);
    }
    
    return content;
  };

  const getPlainText = () => {
    return chunks.map(chunk => chunk.content).join(' ');
  };

  const isBookmarked = (chunkId: string) => {
    return bookmarks.some(b => b.chunkId === chunkId);
  };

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
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-base font-semibold">Reading View</h2>
          <p className="text-xs text-muted-foreground">Select any text for translation, definitions, or simplified explanations</p>
        </div>
        <Button
          variant={isSpeaking ? "default" : "outline"}
          size="sm"
          onClick={() => toggle(getPlainText())}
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

      <div className="mb-3">
        <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
          <span>Progress</span>
          <span>{progress}%</span>
        </div>
        <Progress value={progress} className="h-1.5" />
      </div>

      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto pr-2 space-y-3"
        onMouseUp={handleMouseUp}
        onScroll={handleScroll}
        style={{
          fontSize: `${settings.fontSize}px`,
          letterSpacing: `${settings.letterSpacing}em`,
          lineHeight: settings.lineHeight,
          wordSpacing: `${settings.wordSpacing || 0.15}em`,
        }}
      >
        {chunks.map((chunk, index) => (
          <div
            key={chunk.id}
            className={`reading-chunk group relative ${chunk.isComplex ? 'complex' : ''} ${simplifiedChunks[chunk.id] ? 'simplified' : ''}`}
            style={{ animationDelay: `${index * 30}ms` }}
          >
            {chunk.isComplex && !simplifiedChunks[chunk.id] && (
              <div className="flex items-center gap-1.5 mb-2 text-[10px] text-amber-600">
                <AlertTriangle className="w-3 h-3" />
                <span>Complex section</span>
              </div>
            )}
            {simplifiedChunks[chunk.id] && (
              <div className="flex items-center gap-1.5 mb-2 text-[10px] text-primary">
                <Sparkles className="w-3 h-3" />
                <span>Simplified</span>
              </div>
            )}
            <div className="flex gap-2">
              <p className="flex-1" dangerouslySetInnerHTML={{ __html: getDisplayContent(chunk) }} />
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  onClick={() => handleSimplifyChunk(chunk)}
                  disabled={simplifyingChunk === chunk.id}
                  className={`opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-primary/10 ${
                    simplifiedChunks[chunk.id] ? 'opacity-100 text-primary bg-primary/10' : ''
                  }`}
                  title={simplifiedChunks[chunk.id] ? 'Show original' : 'Simplify text'}
                >
                  {simplifyingChunk === chunk.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                </button>
                {onAddBookmark && (
                  <button
                    onClick={() => onAddBookmark(chunk.id, chunk.content)}
                    className={`opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-muted ${
                      isBookmarked(chunk.id) ? 'opacity-100 text-primary' : ''
                    }`}
                    title={isBookmarked(chunk.id) ? 'Bookmarked' : 'Add bookmark'}
                  >
                    {isBookmarked(chunk.id) ? (
                      <BookmarkIcon className="w-4 h-4 fill-current" />
                    ) : (
                      <BookmarkPlus className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>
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
