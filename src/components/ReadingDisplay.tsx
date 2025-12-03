import { useState, useCallback, useEffect, useRef, memo, useMemo } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData, Annotation } from '@/types/reading';
import { highlightKeywords } from '@/utils/textProcessor';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Volume2, VolumeX, BookmarkPlus, Bookmark as BookmarkIcon, Sparkles, Loader2, Languages, MessageSquarePlus, X } from 'lucide-react';
import { Button } from './ui/button';
import { useSpeech } from '@/hooks/useSpeech';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Textarea } from './ui/textarea';
import { cn } from '@/lib/utils';

interface ReadingDisplayProps {
  chunks: TextChunk[];
  settings: ReadingSettings;
  bookmarks: string[];
  onToggleBookmark: (chunkId: string, text: string) => void;
  annotations: Annotation[];
  onAddAnnotation: (chunkId: string, note: string, highlightedText: string) => void;
  onRemoveAnnotation: (id: string) => void;
  onUpdateSetting: <K extends keyof ReadingSettings>(key: K, value: ReadingSettings[K]) => void;
}

// Memoized chunk component for performance
const ChunkItem = memo(function ChunkItem({
  chunk,
  settings,
  isBookmarked,
  simplifiedContent,
  translatedContent,
  isSimplifying,
  isTranslating,
  onSimplify,
  onTranslate,
  onBookmark,
  annotations,
  onAddAnnotation,
  onRemoveAnnotation,
  isFocused,
  focusMode,
}: {
  chunk: TextChunk;
  settings: ReadingSettings;
  isBookmarked: boolean;
  simplifiedContent?: string;
  translatedContent?: string;
  isSimplifying: boolean;
  isTranslating: boolean;
  onSimplify: () => void;
  onTranslate: () => void;
  onBookmark: () => void;
  annotations: Annotation[];
  onAddAnnotation: (note: string) => void;
  onRemoveAnnotation: (id: string) => void;
  isFocused: boolean;
  focusMode: boolean;
}) {
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState('');

  const displayContent = useMemo(() => {
    let content = translatedContent || simplifiedContent || chunk.content;
    if (settings.highlightKeywords && chunk.keywords.length > 0) {
      content = highlightKeywords(content, chunk.keywords);
    }
    return content;
  }, [chunk, settings.highlightKeywords, simplifiedContent, translatedContent]);

  const handleSaveNote = () => {
    if (noteText.trim()) {
      onAddAnnotation(noteText.trim());
      setNoteText('');
      setShowNoteInput(false);
    }
  };

  return (
    <div 
      className={cn(
        "reading-chunk group relative transition-opacity duration-300",
        chunk.isComplex && !simplifiedContent ? 'complex' : '',
        simplifiedContent ? 'simplified' : '',
        translatedContent ? 'translated' : '',
        focusMode && !isFocused && 'opacity-30'
      )}
    >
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
      {translatedContent && (
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-blue-600">
          <Languages className="w-3 h-3" />
          <span>Translated</span>
        </div>
      )}
      <div className="flex gap-2">
        <p className="flex-1" dangerouslySetInnerHTML={{ __html: displayContent }} />
        <div className="flex flex-col gap-1 shrink-0">
          <button
            onClick={onSimplify}
            disabled={isSimplifying}
            className={cn(
              "opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-primary/10",
              simplifiedContent && 'opacity-100 text-primary bg-primary/10'
            )}
            title={simplifiedContent ? 'Show original' : 'Simplify text'}
          >
            {isSimplifying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={onTranslate}
            disabled={isTranslating}
            className={cn(
              "opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-blue-500/10",
              translatedContent && 'opacity-100 text-blue-600 bg-blue-500/10'
            )}
            title={translatedContent ? 'Show original' : 'Translate'}
          >
            {isTranslating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Languages className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={onBookmark}
            className={cn(
              "opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-muted",
              isBookmarked && 'opacity-100 text-primary'
            )}
            title={isBookmarked ? 'Remove bookmark' : 'Add bookmark'}
          >
            {isBookmarked ? (
              <BookmarkIcon className="w-4 h-4 fill-current" />
            ) : (
              <BookmarkPlus className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => setShowNoteInput(!showNoteInput)}
            className={cn(
              "opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-muted",
              (showNoteInput || annotations.length > 0) && 'opacity-100 text-amber-600'
            )}
            title="Add note"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Annotations */}
      {annotations.length > 0 && (
        <div className="mt-2 space-y-1">
          {annotations.map(ann => (
            <div key={ann.id} className="flex items-start gap-2 p-2 bg-amber-50 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-800 text-xs">
              <p className="flex-1 text-amber-800 dark:text-amber-200">{ann.note}</p>
              <button
                onClick={() => onRemoveAnnotation(ann.id)}
                className="p-0.5 hover:bg-amber-200 dark:hover:bg-amber-800 rounded"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Note input */}
      {showNoteInput && (
        <div className="mt-2 space-y-1.5">
          <Textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Add your note..."
            className="text-xs h-16 resize-none"
          />
          <div className="flex gap-1.5">
            <Button size="sm" className="h-6 text-xs px-2" onClick={handleSaveNote}>
              Save
            </Button>
            <Button size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={() => setShowNoteInput(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
});

export const ReadingDisplay = memo(function ReadingDisplay({ 
  chunks, 
  settings, 
  bookmarks,
  onToggleBookmark,
  annotations,
  onAddAnnotation,
  onRemoveAnnotation,
  onUpdateSetting,
}: ReadingDisplayProps) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);
  const [simplifiedChunks, setSimplifiedChunks] = useState<Record<string, string>>({});
  const [translatedChunks, setTranslatedChunks] = useState<Record<string, string>>({});
  const [simplifyingChunk, setSimplifyingChunk] = useState<string | null>(null);
  const [translatingChunk, setTranslatingChunk] = useState<string | null>(null);
  const [focusedChunkIndex, setFocusedChunkIndex] = useState<number>(0);
  const { isSpeaking, toggle, stop } = useSpeech();
  const containerRef = useRef<HTMLDivElement>(null);
  const chunkRefs = useRef<(HTMLDivElement | null)[]>([]);

  const handleMouseUp = useCallback(() => {
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim();
    
    if (selectedText && selectedText.length > 1) {
      const range = sel?.getRangeAt(0);
      if (range) {
        const startContainer = range.startContainer;
        const endContainer = range.endContainer;
        
        if (startContainer.nodeType === Node.TEXT_NODE && endContainer.nodeType === Node.TEXT_NODE) {
          const text = startContainer.textContent || '';
          const endText = endContainer.textContent || '';
          
          let startOffset = range.startOffset;
          while (startOffset > 0 && /\w/.test(text[startOffset - 1])) {
            startOffset--;
          }
          
          let endOffset = range.endOffset;
          while (endOffset < endText.length && /\w/.test(endText[endOffset])) {
            endOffset++;
          }
          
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

  // Update focused chunk based on scroll position
  useEffect(() => {
    if (!settings.focusMode || !containerRef.current) return;

    const handleScroll = () => {
      const container = containerRef.current;
      if (!container) return;

      const containerRect = container.getBoundingClientRect();
      const containerCenter = containerRect.top + containerRect.height / 2;

      let closestIndex = 0;
      let closestDistance = Infinity;

      chunkRefs.current.forEach((ref, index) => {
        if (ref) {
          const rect = ref.getBoundingClientRect();
          const chunkCenter = rect.top + rect.height / 2;
          const distance = Math.abs(chunkCenter - containerCenter);
          if (distance < closestDistance) {
            closestDistance = distance;
            closestIndex = index;
          }
        }
      });

      setFocusedChunkIndex(closestIndex);
    };

    const container = containerRef.current;
    container.addEventListener('scroll', handleScroll);
    handleScroll();

    return () => container.removeEventListener('scroll', handleScroll);
  }, [settings.focusMode, chunks.length]);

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

  const handleTranslateChunk = useCallback(async (chunk: TextChunk) => {
    if (translatedChunks[chunk.id]) {
      setTranslatedChunks(prev => {
        const next = { ...prev };
        delete next[chunk.id];
        return next;
      });
      return;
    }

    setTranslatingChunk(chunk.id);
    try {
      const { data, error } = await supabase.functions.invoke('translate', {
        body: { text: chunk.content, targetLang: settings.lastTranslateLang }
      });

      if (error) throw error;
      
      setTranslatedChunks(prev => ({
        ...prev,
        [chunk.id]: data.result
      }));
    } catch (err) {
      toast.error('Failed to translate text');
    } finally {
      setTranslatingChunk(null);
    }
  }, [translatedChunks, settings.lastTranslateLang]);

  const plainText = useMemo(() => {
    return chunks.map(chunk => chunk.content).join(' ');
  }, [chunks]);

  const getAnnotationsForChunk = useCallback((chunkId: string) => {
    return annotations.filter(a => a.chunkId === chunkId);
  }, [annotations]);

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
        {chunks.map((chunk, index) => (
          <div key={chunk.id} ref={el => chunkRefs.current[index] = el}>
            <ChunkItem
              chunk={chunk}
              settings={settings}
              isBookmarked={bookmarks.includes(chunk.id)}
              simplifiedContent={simplifiedChunks[chunk.id]}
              translatedContent={translatedChunks[chunk.id]}
              isSimplifying={simplifyingChunk === chunk.id}
              isTranslating={translatingChunk === chunk.id}
              onSimplify={() => handleSimplifyChunk(chunk)}
              onTranslate={() => handleTranslateChunk(chunk)}
              onBookmark={() => onToggleBookmark(chunk.id, chunk.content)}
              annotations={getAnnotationsForChunk(chunk.id)}
              onAddAnnotation={(note) => onAddAnnotation(chunk.id, note, chunk.content.slice(0, 50))}
              onRemoveAnnotation={onRemoveAnnotation}
              isFocused={index === focusedChunkIndex}
              focusMode={settings.focusMode}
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
});
