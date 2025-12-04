import { useState, useCallback, useEffect, useRef, memo, useMemo, forwardRef, useImperativeHandle } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData, Annotation } from '@/types/reading';
import { highlightKeywords, applyBionicReading, applyUserHighlights } from '@/utils/textProcessor';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Volume2, VolumeX, Sparkles, Loader2, Languages, X, MessageSquarePlus, Mic, MicOff, Pause, Play, Square, SkipBack, SkipForward } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { useSpeech } from '@/hooks/useSpeech';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ReadingDisplayProps {
  chunks: TextChunk[];
  settings: ReadingSettings;
  annotations: Annotation[];
  onAddAnnotation: (chunkId: string, note: string, highlightedText: string) => void;
  onRemoveAnnotation: (id: string) => void;
  onUpdateSetting: <K extends keyof ReadingSettings>(key: K, value: ReadingSettings[K]) => void;
  userHighlights?: string[];
  onToggleHighlight?: (text: string) => boolean;
  isHighlighted?: (text: string) => boolean;
  scrollContainerRef?: React.RefObject<HTMLDivElement>;
  onAddToDictionary?: (word: string, definition: string) => void;
}

export interface ReadingDisplayRef {
  toggleSpeech: () => void;
  nextParagraph: () => void;
  prevParagraph: () => void;
  skipForward: () => void;
  skipBackward: () => void;
  stopSpeech: () => void;
  isSpeaking: boolean;
  isPaused: boolean;
  speed: number;
  changeSpeed: (speed: number) => void;
}

// Speech recognition types
interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: () => void;
  onresult: (event: any) => void;
  onerror: (event: any) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

// Memoized chunk component for performance
const ChunkItem = memo(function ChunkItem({
  chunk,
  settings,
  simplifiedContent,
  translatedContent,
  isSimplifying,
  isTranslating,
  onSimplify,
  onTranslate,
  annotations,
  onRemoveAnnotation,
  onAddAnnotation,
  isFocused,
  focusMode,
  userHighlights,
  isTtsActive,
}: {
  chunk: TextChunk;
  settings: ReadingSettings;
  simplifiedContent?: string;
  translatedContent?: string;
  isSimplifying: boolean;
  isTranslating: boolean;
  onSimplify: () => void;
  onTranslate: () => void;
  annotations: Annotation[];
  onRemoveAnnotation: (id: string) => void;
  onAddAnnotation: (note: string) => void;
  isFocused: boolean;
  focusMode: boolean;
  userHighlights?: string[];
  isTtsActive: boolean;
}) {
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const startVoiceInput = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      toast.error('Voice input not supported');
      return;
    }
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition: SpeechRecognitionInstance = new SpeechRecognitionAPI();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.onstart = () => setIsRecording(true);
    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results).map((r: any) => r[0].transcript).join('');
      setNoteText(transcript);
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopVoiceInput = () => {
    recognitionRef.current?.stop();
    setIsRecording(false);
  };

  const handleSaveNote = () => {
    if (noteText.trim()) {
      onAddAnnotation(noteText.trim());
      setNoteText('');
      setShowNoteInput(false);
      toast.success('Note saved');
    }
  };
  const displayContent = useMemo(() => {
    let content = simplifiedContent || chunk.content;
    
    // Apply user highlights
    if (userHighlights && userHighlights.length > 0) {
      content = applyUserHighlights(content, userHighlights);
    }
    
    // Apply keyword highlights
    if (settings.highlightKeywords && chunk.keywords.length > 0) {
      content = highlightKeywords(content, chunk.keywords);
    }
    
    // Apply bionic reading last
    if (settings.bionicReading) {
      content = applyBionicReading(content);
    }
    
    return content;
  }, [chunk, settings.highlightKeywords, settings.bionicReading, simplifiedContent, userHighlights]);

  // Split text into sentences for side-by-side view
  const splitIntoSentences = (text: string): string[] => {
    return text.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0);
  };

  const originalSentences = translatedContent ? splitIntoSentences(chunk.content) : [];
  const translatedSentences = translatedContent ? splitIntoSentences(translatedContent) : [];

  const [hoveredSentence, setHoveredSentence] = useState<number | null>(null);

  return (
    <div 
      className={cn(
        "reading-chunk group relative transition-all duration-300",
        settings.showComplexIndicators && chunk.isComplex && !simplifiedContent ? 'complex' : '',
        simplifiedContent ? 'simplified' : '',
        translatedContent ? 'translated' : '',
        focusMode && !isFocused && 'opacity-30',
        isTtsActive && !simplifiedContent && !translatedContent && 'tts-active'
      )}
    >
      {settings.showComplexIndicators && chunk.isComplex && !simplifiedContent && (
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
      
      {/* Side-by-side translation view */}
      {translatedContent ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10px] text-blue-600">
              <Languages className="w-3 h-3" />
              <span>Translated</span>
            </div>
            <button
              onClick={onTranslate}
              className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
            >
              Hide translation
            </button>
          </div>
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="grid grid-cols-2 text-[10px] font-medium text-muted-foreground bg-muted/50 border-b border-border">
              <div className="px-3 py-1.5">Original</div>
              <div className="px-3 py-1.5 border-l border-border">Translation</div>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {originalSentences.map((sentence, idx) => (
                <div 
                  key={idx}
                  className={cn(
                    "grid grid-cols-2 border-b border-border/50 last:border-0 transition-colors",
                    hoveredSentence === idx && "bg-primary/10"
                  )}
                  onMouseEnter={() => setHoveredSentence(idx)}
                  onMouseLeave={() => setHoveredSentence(null)}
                >
                  <div className="px-3 py-2 text-sm leading-relaxed">
                    {sentence}
                  </div>
                  <div className="px-3 py-2 text-sm leading-relaxed border-l border-border/50">
                    {translatedSentences[idx] || '...'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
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
                "opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-blue-500/10"
              )}
              title="Translate"
            >
              {isTranslating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Languages className="w-4 h-4" />
              )}
            </button>
            <button
              onClick={() => setShowNoteInput(!showNoteInput)}
              className={cn(
                "opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-amber-500/10",
                showNoteInput && 'opacity-100 text-amber-600 bg-amber-500/10'
              )}
              title="Add note"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Note input */}
      {showNoteInput && (
        <div className="mt-3 space-y-2 p-3 bg-muted/30 rounded-lg border border-border">
          <div className="relative">
            <Textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add your note..."
              className="text-xs h-16 resize-none pr-10"
              autoFocus
            />
            <button
              type="button"
              onClick={isRecording ? stopVoiceInput : startVoiceInput}
              className={cn(
                "absolute right-2 top-2 p-1.5 rounded-md transition-colors",
                isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-muted hover:bg-muted/80'
              )}
              title={isRecording ? 'Stop recording' : 'Voice input'}
            >
              {isRecording ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
            </button>
          </div>
          <div className="flex gap-2">
            <Button size="sm" className="flex-1 h-7 text-xs" onClick={handleSaveNote} disabled={!noteText.trim()}>
              Save Note
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setShowNoteInput(false); setNoteText(''); }}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Annotations */}
      {annotations.length > 0 && (
        <div className="mt-2 space-y-1">
          {annotations.map(ann => (
            <div key={ann.id} className="flex items-start gap-2 p-2 bg-amber-50 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-800 text-xs">
              <div className="flex-1">
                <p className="text-amber-600 dark:text-amber-400 text-[10px] mb-0.5">"{ann.highlightedText.slice(0, 30)}..."</p>
                <p className="text-amber-800 dark:text-amber-200">{ann.note}</p>
              </div>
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
    </div>
  );
});

export const ReadingDisplay = memo(forwardRef<ReadingDisplayRef, ReadingDisplayProps>(function ReadingDisplay({ 
  chunks, 
  settings, 
  annotations,
  onAddAnnotation,
  onRemoveAnnotation,
  onUpdateSetting,
  userHighlights = [],
  onToggleHighlight,
  isHighlighted,
  scrollContainerRef,
  onAddToDictionary,
}, ref) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);
  const [simplifiedChunks, setSimplifiedChunks] = useState<Record<string, string>>({});
  const [translatedChunks, setTranslatedChunks] = useState<Record<string, string>>({});
  const [simplifyingChunk, setSimplifyingChunk] = useState<string | null>(null);
  const [translatingChunk, setTranslatingChunk] = useState<string | null>(null);
  const [focusedChunkIndex, setFocusedChunkIndex] = useState<number>(0);
  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);
  const { isSpeaking, isPaused, currentWordIndex, estimatedWordIndex, toggle, pause, resume, stop, speed, changeSpeed, progress, totalWords, skipForward, skipBackward } = useSpeech();
  const containerRef = useRef<HTMLDivElement>(null);
  const chunkRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastScrolledChunkRef = useRef<number>(-1);

  // Calculate word offsets and total words for each chunk
  const { chunkWordOffsets, totalWordCount } = useMemo(() => {
    const offsets: number[] = [];
    let cumulative = 0;
    for (const chunk of chunks) {
      offsets.push(cumulative);
      cumulative += chunk.content.split(/\s+/).filter(w => w.length > 0).length;
    }
    return { chunkWordOffsets: offsets, totalWordCount: cumulative };
  }, [chunks]);

  // Calculate which chunk is currently being read by TTS
  // Use estimatedWordIndex which updates continuously based on time
  const activeTtsChunkIndex = useMemo(() => {
    if ((!isSpeaking && !isPaused) || chunks.length === 0) {
      return -1;
    }
    
    // Use the continuously updating estimatedWordIndex
    const wordIdx = estimatedWordIndex >= 0 ? estimatedWordIndex : currentWordIndex;
    
    if (wordIdx >= 0) {
      for (let i = chunkWordOffsets.length - 1; i >= 0; i--) {
        if (wordIdx >= chunkWordOffsets[i]) {
          return i;
        }
      }
    }
    
    // Fallback to progress-based estimation
    if (progress > 0 && totalWordCount > 0) {
      const progressWordIndex = Math.floor((progress / 100) * totalWordCount);
      for (let i = chunkWordOffsets.length - 1; i >= 0; i--) {
        if (progressWordIndex >= chunkWordOffsets[i]) {
          return i;
        }
      }
    }
    
    return 0; // Default to first chunk when speaking
  }, [isSpeaking, isPaused, currentWordIndex, estimatedWordIndex, progress, chunkWordOffsets, totalWordCount, chunks.length]);

  // Auto-scroll to current chunk when speaking
  useEffect(() => {
    if ((isSpeaking || isPaused) && activeTtsChunkIndex >= 0 && chunks.length > 0) {
      // Only scroll if we moved to a different chunk
      if (activeTtsChunkIndex !== lastScrolledChunkRef.current) {
        lastScrolledChunkRef.current = activeTtsChunkIndex;
        
        const chunkEl = chunkRefs.current[activeTtsChunkIndex];
        if (chunkEl) {
          chunkEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    } else if (!isSpeaking && !isPaused) {
      lastScrolledChunkRef.current = -1;
    }
  }, [isSpeaking, isPaused, activeTtsChunkIndex, chunks.length]);

  const plainText = useMemo(() => {
    return chunks.map(chunk => chunk.content).join(' ');
  }, [chunks]);

  // Expose methods via ref for keyboard shortcuts
  useImperativeHandle(ref, () => ({
    toggleSpeech: () => {
      if (isSpeaking && !isPaused) {
        pause();
      } else if (isPaused) {
        resume();
      } else {
        toggle(plainText, settings.voiceId);
      }
    },
    nextParagraph: () => {
      if (chunks.length === 0) return;
      const nextIndex = Math.min(focusedChunkIndex + 1, chunks.length - 1);
      setFocusedChunkIndex(nextIndex);
      chunkRefs.current[nextIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    prevParagraph: () => {
      if (chunks.length === 0) return;
      const prevIndex = Math.max(focusedChunkIndex - 1, 0);
      setFocusedChunkIndex(prevIndex);
      chunkRefs.current[prevIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    skipForward: () => skipForward(),
    skipBackward: () => skipBackward(),
    stopSpeech: () => stop(),
    isSpeaking,
    isPaused,
    speed,
    changeSpeed,
  }), [chunks, focusedChunkIndex, toggle, pause, resume, isSpeaking, isPaused, plainText, settings.voiceId, skipForward, skipBackward, stop, speed, changeSpeed]);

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
          
          // Find which chunk was selected
          const chunkElement = (startContainer.parentElement?.closest('.reading-chunk') as HTMLElement);
          const chunkIndex = chunkRefs.current.findIndex(ref => ref?.contains(chunkElement));
          if (chunkIndex >= 0 && chunks[chunkIndex]) {
            setSelectedChunkId(chunks[chunkIndex].id);
          }
          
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
  }, [chunks]);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    // Don't close if clicking on selection popup or radix portal (select dropdown)
    if (!target.closest('.selection-popup') && !target.closest('[data-radix-popper-content-wrapper]')) {
      setSelection(null);
      setSelectedChunkId(null);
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
    if (!settings.focusMode) return;

    // Use the passed scrollContainerRef or fall back to containerRef
    const scrollContainer = scrollContainerRef?.current || containerRef.current;
    if (!scrollContainer) return;

    const handleScroll = () => {
      if (!scrollContainer || chunks.length === 0) return;

      const containerRect = scrollContainer.getBoundingClientRect();
      const containerTop = containerRect.top;
      const containerBottom = containerRect.bottom;
      const containerCenter = containerTop + containerRect.height / 2;

      // Check if first chunk is visible at top
      const firstRef = chunkRefs.current[0];
      if (firstRef) {
        const firstRect = firstRef.getBoundingClientRect();
        // If top of first chunk is below container top (or close to it), focus first
        if (firstRect.top >= containerTop - 50) {
          setFocusedChunkIndex(0);
          return;
        }
      }

      // Check if last chunk is visible at bottom
      const lastRef = chunkRefs.current[chunks.length - 1];
      if (lastRef) {
        const lastRect = lastRef.getBoundingClientRect();
        // If bottom of last chunk is above container bottom (or close to it), focus last
        if (lastRect.bottom <= containerBottom + 50) {
          setFocusedChunkIndex(chunks.length - 1);
          return;
        }
      }

      // Default: find chunk closest to center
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

    scrollContainer.addEventListener('scroll', handleScroll);
    // Run immediately and also after a short delay to ensure refs are populated
    handleScroll();
    const timeout = setTimeout(handleScroll, 100);

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
      clearTimeout(timeout);
    };
  }, [settings.focusMode, chunks.length, scrollContainerRef]);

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

  const getAnnotationsForChunk = useCallback((chunkId: string) => {
    return annotations.filter(a => a.chunkId === chunkId);
  }, [annotations]);

  const handleAddAnnotationFromPopup = useCallback((note: string, highlightedText: string) => {
    if (selectedChunkId) {
      onAddAnnotation(selectedChunkId, note, highlightedText);
    }
  }, [selectedChunkId, onAddAnnotation]);

  // Calculate text stats - must be before early return
  const textWordCount = useMemo(() => {
    return plainText.split(/\s+/).filter(w => w.length > 0).length;
  }, [plainText]);

  const readingTimeEstimate = useMemo(() => {
    if (textWordCount === 0) return 0;
    // 150 words per minute at 1x speed
    return Math.ceil((textWordCount / 150) * 60 / speed);
  }, [textWordCount, speed]);

  // Format reading time (not a hook, just a helper)
  const formatTime = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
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
      <div className="flex items-center justify-between mb-3 gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Reading View</h2>
          <p className="text-xs text-muted-foreground truncate">
            {chunks.length > 0 ? (
              <span>{textWordCount} words • ~{formatTime(readingTimeEstimate)} at {speed.toFixed(1)}x</span>
            ) : (
              <>
                <span className="hidden sm:inline">Space: play/pause • ↑↓: navigate</span>
                <span className="sm:hidden">Select text for options</span>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {/* Speed control */}
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="tabular-nums">{speed.toFixed(1)}x</span>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={speed}
              onChange={(e) => changeSpeed(parseFloat(e.target.value))}
              className="w-16 h-1.5 accent-primary cursor-pointer"
              title="Playback speed"
            />
          </div>
          {/* TTS Controls */}
          {(isSpeaking || isPaused) ? (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={skipBackward}
                className="shrink-0 h-8 text-xs px-2"
                title="Skip back 10s"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toggle(plainText, settings.voiceId)}
                className="shrink-0 h-8 text-xs px-2"
                title={isPaused ? "Resume" : "Pause"}
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={skipForward}
                className="shrink-0 h-8 text-xs px-2"
                title="Skip forward 10s"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={stop}
                className="shrink-0 h-8 text-xs px-2"
                title="Stop"
              >
                <Square className="w-3.5 h-3.5" />
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => toggle(plainText, settings.voiceId)}
              className="shrink-0 h-8 text-xs"
              disabled={chunks.length === 0}
            >
              <Volume2 className="w-3.5 h-3.5 mr-1" />
              Listen
            </Button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {(isSpeaking || isPaused) && (
        <div className="mb-3 space-y-1">
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div 
              className={cn(
                "h-full rounded-full",
                isPaused ? "bg-muted-foreground/50" : "bg-primary"
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[10px] text-muted-foreground text-right tabular-nums">
            {isPaused && <span className="mr-1">(Paused)</span>}
            {progress}%
          </p>
        </div>
      )}

      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto pr-2 space-y-3"
        onMouseUp={handleMouseUp}
        style={{
          fontSize: `${settings.fontSize}px`,
          letterSpacing: `${settings.letterSpacing}em`,
          lineHeight: settings.lineHeight,
          wordSpacing: `${settings.wordSpacing || 0.15}em`,
          fontFamily: settings.fontFamily === 'Atkinson Hyperlegible' 
            ? "'Atkinson Hyperlegible', sans-serif" 
            : settings.fontFamily === 'OpenDyslexic'
            ? "'OpenDyslexic', cursive, sans-serif"
            : `${settings.fontFamily}, sans-serif`,
        }}
      >
        {chunks.map((chunk, index) => (
          <div key={chunk.id} ref={el => chunkRefs.current[index] = el}>
            <ChunkItem
              chunk={chunk}
              settings={settings}
              simplifiedContent={simplifiedChunks[chunk.id]}
              translatedContent={translatedChunks[chunk.id]}
              isSimplifying={simplifyingChunk === chunk.id}
              isTranslating={translatingChunk === chunk.id}
              onSimplify={() => handleSimplifyChunk(chunk)}
              onTranslate={() => handleTranslateChunk(chunk)}
              annotations={getAnnotationsForChunk(chunk.id)}
              onRemoveAnnotation={onRemoveAnnotation}
              onAddAnnotation={(note) => onAddAnnotation(chunk.id, note, chunk.content.slice(0, 50))}
              isFocused={index === focusedChunkIndex}
              focusMode={settings.focusMode}
              userHighlights={userHighlights}
              isTtsActive={index === activeTtsChunkIndex}
            />
          </div>
        ))}
      </div>

      {selection && (
        <SelectionPopup
          data={selection}
          onClose={() => {
            setSelection(null);
            setSelectedChunkId(null);
          }}
          lastTranslateLang={settings.lastTranslateLang}
          onLanguageChange={(lang) => onUpdateSetting('lastTranslateLang', lang)}
          isHighlighted={isHighlighted ? isHighlighted(selection.text) : false}
          onToggleHighlight={onToggleHighlight}
          onAddToDictionary={onAddToDictionary}
        />
      )}
    </div>
  );
}));
