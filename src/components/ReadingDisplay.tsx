import { positionPercent, countWords, minDwellMs, leadingParagraphs } from "@/lib/readingMetrics";
import { isReaderActive } from "@/hooks/useReadingStats";
import { translationMeta, prefersReducedMotion } from "@/lib/readerEntry";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { requireAuth, invokeAiText } from '@/lib/requireAuth';
import { translateText } from '@/lib/freeLookup';
import { useState, useCallback, useEffect, useRef, memo, useMemo, forwardRef, useImperativeHandle } from 'react';
import { TextChunk, ReadingSettings, SelectionPopupData, Annotation } from '@/types/reading';
import { highlightKeywords, applyBionicReading, applyUserHighlights, sanitizeHtml } from '@/utils/textProcessor';
import { extractMath, restoreMath } from '@/utils/math';
import { SelectionPopup } from './SelectionPopup';
import { AlertTriangle, Sparkles, Loader2, Languages, X, MessageSquarePlus, Mic, MicOff, MoreVertical, Volume2 } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { useSpeech, TTSEngine } from '@/hooks/useSpeech';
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
  onAddToDictionary?: (word: string, definition: string, chunkId?: string | null) => boolean | void;
  ttsEngine?: TTSEngine;
  minimaxVoice?: string;
  sessionId?: string;
  initialProgress?: number;
  onPositionChange?: (progress: number) => void;
  /** Called once per paragraph that stayed on screen long enough to have been read. */
  onRead?: (key: string, paragraphWords: number, documentWords: number) => void;
  /** Words already counted for this text today, so a reload does not count them twice. */
  creditedToday?: (key: string) => number;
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
  isLoading: boolean;
  browserVoices: SpeechSynthesisVoice[];
  translateAll: () => void;
  hideTranslations: () => void;
  translatedCount: number;
  isTranslatingAll: boolean;
}

interface ChunkTranslation { text: string; lang: string }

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
  translation,
  targetLanguage,
  isSimplifying,
  isTranslating,
  onSimplify,
  onTranslate,
  onListenFromHere,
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
  translation?: ChunkTranslation;
  targetLanguage: string;
  isSimplifying: boolean;
  isTranslating: boolean;
  onSimplify: () => void;
  onTranslate: () => void;
  onListenFromHere: () => void;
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
  const noteTriggerRef = useRef<HTMLButtonElement>(null);
  const openingNote = useRef(false);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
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
      noteTriggerRef.current?.focus();
      toast.success('Note saved');
    }
  };
  const mathParts = useMemo(
    () => extractMath(simplifiedContent || chunk.content),
    [chunk.content, simplifiedContent]
  );

  const displayContent = useMemo(() => {
    let content = mathParts.text;
    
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
  }, [chunk, settings.highlightKeywords, settings.bionicReading, simplifiedContent, userHighlights, mathParts]);

  return (
    <div 
      className={cn(
        "reading-chunk group relative transition-all duration-300",
        settings.showComplexIndicators && chunk.isComplex && !simplifiedContent ? 'complex' : '',
        simplifiedContent ? 'simplified' : '',
        focusMode && !isFocused && 'opacity-30',
        isTtsActive && !simplifiedContent && 'tts-active'
      )}
    >
      {settings.showComplexIndicators && chunk.isComplex && !simplifiedContent && (
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-amber-600">
          <AlertTriangle className="w-3 h-3" />
          <span>Difficult passage</span>
        </div>
      )}
      {simplifiedContent && (
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-primary">
          <Sparkles className="w-3 h-3" />
          <span>Simplified</span>
        </div>
      )}
      <div className="flex gap-2">
        <div className="flex-1 min-w-0">
          <p className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: restoreMath(sanitizeHtml(displayContent), mathParts.math) }} />
          {translation && (
            <div className="mt-3 pl-3 border-l-2 border-muted-foreground" data-translation>
              <p className="mb-1 text-sm font-medium text-muted-foreground" style={{ letterSpacing: 'normal', lineHeight: 1.4 }}>
                {translationMeta(translation.lang).label} translation
              </p>
              <p lang={translation.lang} dir={translationMeta(translation.lang).dir} className="whitespace-pre-wrap">{translation.text}</p>
            </div>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              ref={noteTriggerRef}
              type="button"
              className="paragraph-actions shrink-0 self-start w-9 h-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Paragraph actions"
              title="Paragraph actions"
            >
              {isSimplifying || isTranslating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <MoreVertical className="w-4 h-4" aria-hidden="true" />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-72"
            onCloseAutoFocus={(e) => { if (openingNote.current) { openingNote.current = false; e.preventDefault(); noteInputRef.current?.focus(); } }}
          >
            <DropdownMenuItem onSelect={onListenFromHere} className="gap-2 min-h-11 text-sm">
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              Listen from here
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onTranslate} disabled={isTranslating} className="gap-2 min-h-11 text-sm items-start">
              <Languages className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              {translation ? 'Hide translation' : (
                <span>
                  Translate into {targetLanguage}
                  <span className="block text-xs text-muted-foreground">Sends this paragraph to Google Translate</span>
                </span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onSimplify} disabled={isSimplifying} className="gap-2 min-h-11 text-sm items-start">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              {simplifiedContent ? 'Show original wording' : (
                <span>
                  Simplify
                  <span className="block text-xs text-muted-foreground">Needs an account. Sends this paragraph to the AI service</span>
                </span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => { openingNote.current = !showNoteInput; setShowNoteInput(!showNoteInput); }} className="gap-2 min-h-11 text-sm">
              <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              {showNoteInput ? 'Close note' : 'Add note'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Note input */}
      {showNoteInput && (
        <div className="mt-3 space-y-2 p-3 bg-muted/30 rounded-lg border border-border">
          <div className="relative">
            <Textarea
              ref={noteInputRef}
              aria-label="Note for this paragraph"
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
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setShowNoteInput(false); setNoteText(''); noteTriggerRef.current?.focus(); }}>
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
                aria-label="Delete note" className="p-0.5 hover:bg-amber-200 dark:hover:bg-amber-800 rounded"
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
  ttsEngine: ttsEngineProp,
  minimaxVoice: minimaxVoiceProp,
  sessionId, initialProgress = 0, onPositionChange, onRead, creditedToday,
}, ref) {
  const [selection, setSelection] = useState<SelectionPopupData | null>(null);
  const [simplifiedChunks, setSimplifiedChunks] = useState<Record<string, string>>({});
  const [translatedChunks, setTranslatedChunks] = useState<Record<string, ChunkTranslation>>({});
  const [isTranslatingAll, setIsTranslatingAll] = useState(false);
  const translateRun = useRef(0);
  const anchor = useRef<{ index: number; delta: number } | null>(null);
  const correctedTo = useRef(-1);
  const anchoredHeight = useRef(-1);
  const [simplifyingChunk, setSimplifyingChunk] = useState<string | null>(null);
  const [translatingChunk, setTranslatingChunk] = useState<string | null>(null);
  const [focusedChunkIndex, setFocusedChunkIndex] = useState<number>(0);
  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);
  const { isSpeaking, isPaused, currentWordIndex, estimatedWordIndex, toggle, pause, resume, stop, speed, changeSpeed, progress, skipForward, skipBackward, speakFromPosition, ttsEngine, setTtsEngine, minimaxVoice, setMinimaxVoice, isLoading, voices: browserVoices } = useSpeech();
  const containerRef = useRef<HTMLDivElement>(null);
  const chunkRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastScrolledChunkRef = useRef<number>(-1);

  // Sync TTS engine/voice from parent props
  useEffect(() => {
    if (ttsEngineProp && ttsEngineProp !== ttsEngine) setTtsEngine(ttsEngineProp);
  }, [ttsEngineProp, ttsEngine, setTtsEngine]);

  useEffect(() => {
    if (minimaxVoiceProp && minimaxVoiceProp !== minimaxVoice) setMinimaxVoice(minimaxVoiceProp);
  }, [minimaxVoiceProp, minimaxVoice, setMinimaxVoice]);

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

  const restoredSession = useRef<string | undefined>();
  useEffect(() => {
    if (!chunks.length || !sessionId) { restoredSession.current = undefined; return; }
    if (sessionId && restoredSession.current !== sessionId && chunks.length) {
      restoredSession.current = sessionId;
      const i = Math.round(initialProgress / 100 * Math.max(0, chunks.length - 1));
      chunkRefs.current[i]?.scrollIntoView({ block: 'start' });
    }
  }, [sessionId, chunks]);

  useEffect(() => {
    const scroller = scrollContainerRef?.current;
    if (!scroller || !chunks.length) return;
    const report = () => {
      const rect = scroller.getBoundingClientRect();
      let last = -1;
      let first = -1;
      let held = -1;
      chunkRefs.current.forEach((el, i) => {
        if (!el) return;
        const b = el.getBoundingClientRect();
        if (b.top < rect.bottom && b.bottom > rect.top) {
          last = i;
          if (first < 0) first = i;
          // Hold on to the first paragraph with text still showing, not one whose last sliver is leaving the top.
          if (held < 0 && b.bottom > rect.top + 48) held = i;
        }
      });
      // Only a scroll the reader made moves the anchor. A scroll caused by our own correction, or by the
      // browser clamping the position while a font or spacing change is still settling (the text height
      // differs from when the anchor was taken), must not, or the place is lost.
      const settled = scroller.scrollHeight === anchoredHeight.current || !anchor.current;
      if (first >= 0 && scroller.clientHeight > 0 && settled && Math.abs(scroller.scrollTop - correctedTo.current) >= 1) {
        anchoredHeight.current = scroller.scrollHeight;
        const index = held >= 0 ? held : first;
        anchor.current = { index, delta: chunkRefs.current[index]!.getBoundingClientRect().top - rect.top };
      }
      if (last >= 0) onPositionChange?.(positionPercent(first, chunks.length));
    };
    const timer = window.setTimeout(report, 100);
    scroller.addEventListener('scroll', report);
    return () => { clearTimeout(timer); scroller.removeEventListener('scroll', report); };
  }, [chunks, sessionId]);

  // Keep the paragraph being read in place when type, width or a translation changes the layout,
  // and when the reader comes back after being hidden.
  useEffect(() => {
    const scroller = scrollContainerRef?.current;
    const content = containerRef.current;
    if (!scroller || !content || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const saved = anchor.current;
      const el = saved ? chunkRefs.current[saved.index] : null;
      if (!saved || !el || scroller.clientHeight === 0) return;
      anchoredHeight.current = scroller.scrollHeight;
      const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      if (Math.abs(delta - saved.delta) > 0.5) {
        scroller.scrollTop += delta - saved.delta;
        correctedTo.current = scroller.scrollTop;
      }
    });
    // This effect is the one thing that keeps the place, so the browser's own anchoring is switched off here.
    scroller.style.overflowAnchor = 'none';
    observer.observe(content);
    return () => { observer.disconnect(); scroller.style.overflowAnchor = ''; };
  }, [scrollContainerRef, chunks.length > 0]);

  useEffect(() => {
    anchor.current = null;
    translateRun.current++;
    setIsTranslatingAll(false);
    setTranslatedChunks({});
    setSimplifiedChunks({});
  }, [chunks]);

  // Estimated words read. Being shown is not enough: a paste, a resize, a translation or a jump to the end
  // counts nothing by itself. A paragraph counts once it has stayed on screen, with the reader in front and
  // the person active (or narration speaking), for as long as a fast reader would need. Time goes to one
  // paragraph at a time, top to bottom, so a full screen cannot count faster than that pace.
  useEffect(() => {
    const scroller = scrollContainerRef?.current;
    if (!scroller || !chunks.length || !onRead) return;
    const key = chunks.map(c => c.id).join(':');
    const words = chunks.map(c => countWords(c.content));
    const total = words.reduce((a, b) => a + b, 0);
    // Paragraphs counted since this text was opened stay counted past midnight; a later paragraph simply
    // lands on the new day. What was counted before a reload is only known as a total (see leadingParagraphs).
    let done: Set<number> | null = null;
    const dwell = new Map<number, number>();
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const elapsed = Math.min(1000, Math.max(0, now - lastTick));
      lastTick = now;
      if (!isReaderActive() || scroller.clientHeight === 0) return;
      if (!done) done = new Set(leadingParagraphs(creditedToday?.(key) || 0, words));
      const rect = scroller.getBoundingClientRect();
      for (let i = 0; i < chunks.length; i++) {
        const el = chunkRefs.current[i];
        if (!el || done.has(i)) continue;
        const b = el.getBoundingClientRect();
        const shown = Math.min(b.bottom, rect.bottom) - Math.max(b.top, rect.top);
        if (shown < Math.min(b.height, rect.height) * 0.6) continue;
        const spent = (dwell.get(i) || 0) + elapsed;
        if (spent >= minDwellMs(words[i])) { done.add(i); dwell.delete(i); onRead(key, words[i], total); }
        else dwell.set(i, spent);
        break;
      }
    }, 500);
    return () => clearInterval(timer);
  }, [chunks, onRead, creditedToday, scrollContainerRef]);

  // Auto-scroll to current chunk when speaking
  useEffect(() => {
    if ((isSpeaking || isPaused) && activeTtsChunkIndex >= 0 && chunks.length > 0) {
      // Only scroll if we moved to a different chunk
      if (activeTtsChunkIndex !== lastScrolledChunkRef.current) {
        lastScrolledChunkRef.current = activeTtsChunkIndex;
        
        const chunkEl = chunkRefs.current[activeTtsChunkIndex];
        if (chunkEl) {
          chunkEl.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
        }
      }
    } else if (!isSpeaking && !isPaused) {
      lastScrolledChunkRef.current = -1;
    }
  }, [isSpeaking, isPaused, activeTtsChunkIndex, chunks.length]);

  const plainText = useMemo(() => {
    return chunks.map(chunk => chunk.content).join(' ');
  }, [chunks]);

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
          
          // Find which chunk was selected and compute character offset
          const chunkElement = (startContainer.parentElement?.closest('.reading-chunk') as HTMLElement);
          const chunkIndex = chunkRefs.current.findIndex(ref => ref?.contains(chunkElement));
          let charOffset: number | undefined;
          if (chunkIndex >= 0 && chunks[chunkIndex]) {
            setSelectedChunkId(chunks[chunkIndex].id);
            // Compute character offset: sum lengths of all previous chunks + 1 space each
            let offset = 0;
            for (let i = 0; i < chunkIndex; i++) {
              offset += chunks[i].content.length + 1; // +1 for the joining space
            }
            // Find the selected text position within the current chunk's content
            const chunkContent = chunks[chunkIndex].content;
            const selText = expandedText || selectedText;
            const posInChunk = chunkContent.indexOf(selText);
            if (posInChunk >= 0) {
              charOffset = offset + posInChunk;
            }
          }
          
          setSelection({
            text: expandedText || selectedText,
            x: rect.left + rect.width / 2,
            y: rect.bottom,
            charOffset,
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

    if (!(await requireAuth('AI simplification'))) return;
    setSimplifyingChunk(chunk.id);
    try {
      const result = await invokeAiText(chunk.content, 'simplify', 'AI simplification');
      if (result === null) return;
      setSimplifiedChunks(prev => ({
        ...prev,
        [chunk.id]: result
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

    const lang = settings.lastTranslateLang;
    setTranslatingChunk(chunk.id);
    try {
      const text = await translateText(chunk.content, lang);
      setTranslatedChunks(prev => ({ ...prev, [chunk.id]: { text, lang } }));
    } catch (err) {
      toast.error('Could not translate this paragraph. The original text is unchanged.');
    } finally {
      setTranslatingChunk(null);
    }
  }, [translatedChunks, settings.lastTranslateLang]);

  // Translate every paragraph, one at a time, only when the reader asks for it.
  const translateAll = useCallback(async () => {
    const lang = settings.lastTranslateLang;
    const run = ++translateRun.current;
    setIsTranslatingAll(true);
    try {
      for (const chunk of chunks) {
        if (translateRun.current !== run) return;
        if (translatedChunks[chunk.id]?.lang === lang) continue;
        const text = await translateText(chunk.content, lang);
        if (translateRun.current !== run) return;
        setTranslatedChunks(prev => ({ ...prev, [chunk.id]: { text, lang } }));
      }
    } catch (err) {
      toast.error('Translation stopped before the end. The original text is unchanged.');
    } finally {
      if (translateRun.current === run) setIsTranslatingAll(false);
    }
  }, [chunks, translatedChunks, settings.lastTranslateLang]);

  const hideTranslations = useCallback(() => {
    translateRun.current++;
    setIsTranslatingAll(false);
    setTranslatedChunks({});
  }, []);

  const listenFromChunk = useCallback((index: number) => {
    let offset = 0;
    for (let i = 0; i < index; i++) offset += chunks[i].content.length + 1;
    speakFromPosition(plainText, chunks[index].content, settings.voiceId, speed, offset);
  }, [chunks, plainText, settings.voiceId, speed, speakFromPosition]);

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
      chunkRefs.current[nextIndex]?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    },
    prevParagraph: () => {
      if (chunks.length === 0) return;
      const prevIndex = Math.max(focusedChunkIndex - 1, 0);
      setFocusedChunkIndex(prevIndex);
      chunkRefs.current[prevIndex]?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    },
    skipForward: () => skipForward(),
    skipBackward: () => skipBackward(),
    stopSpeech: () => stop(),
    isSpeaking,
    isPaused,
    speed,
    changeSpeed,
    isLoading,
    browserVoices,
    translateAll,
    hideTranslations,
    translatedCount: Object.keys(translatedChunks).length,
    isTranslatingAll,
  }), [translateAll, hideTranslations, translatedChunks, isTranslatingAll, chunks, focusedChunkIndex, toggle, pause, resume, isSpeaking, isPaused, plainText, settings.voiceId, skipForward, skipBackward, stop, speed, changeSpeed, isLoading, browserVoices]);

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
    return <p className="text-base text-muted-foreground">Nothing is open yet.</p>;
  }

  return (
    <div className="h-full flex flex-col">
      <p className="mb-3 text-sm text-muted-foreground">
        {textWordCount} words • ~{formatTime(readingTimeEstimate)} at {speed.toFixed(1)}x
      </p>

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
          <p className="text-xs text-muted-foreground text-right tabular-nums">
            {isPaused && <span className="mr-1">(Paused)</span>}
            {progress}%
          </p>
        </div>
      )}

      <div 
        ref={containerRef}
        data-narrating={isSpeaking && !isPaused}
        data-narration-paused={isPaused}
        className="flex-1 overflow-y-auto pr-2 space-y-3"
        onMouseUp={handleMouseUp}
        onTouchEnd={() => window.setTimeout(handleMouseUp, 0)}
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
          <div key={chunk.id} tabIndex={-1} data-paragraph-id={chunk.id} ref={el => chunkRefs.current[index] = el}>
            <ChunkItem
              chunk={chunk}
              settings={settings}
              simplifiedContent={simplifiedChunks[chunk.id]}
              translation={translatedChunks[chunk.id]}
              targetLanguage={translationMeta(settings.lastTranslateLang).label}
              onListenFromHere={() => listenFromChunk(index)}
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
            const i = chunks.findIndex(c => c.id === selectedChunkId);
            if (i >= 0) chunkRefs.current[i]?.focus({ preventScroll: true });
            setSelection(null);
            setSelectedChunkId(null);
          }}
          lastTranslateLang={settings.lastTranslateLang}
          onLanguageChange={(lang) => onUpdateSetting('lastTranslateLang', lang)}
          isHighlighted={isHighlighted ? isHighlighted(selection.text) : false}
          onToggleHighlight={onToggleHighlight}
          onAddToDictionary={onAddToDictionary ? (word, definition) => onAddToDictionary(word, definition, selectedChunkId) : undefined}
          onSpeakFromSelection={(selectedText, charOffset) => speakFromPosition(plainText, selectedText, settings.voiceId, speed, charOffset)}
          isSpeakingDocument={isSpeaking || isPaused}
          onStopSpeaking={stop}
        />
      )}
    </div>
  );
}));
