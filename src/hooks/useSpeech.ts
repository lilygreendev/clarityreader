import { useState, useCallback, useRef, useEffect } from 'react';

const MAX_CHUNK_WORDS = 150; // Web Speech API works best with shorter chunks

// Split text into chunks by sentences, keeping under max words
// Improved regex to handle quotations and dialogue properly
function chunkText(text: string, maxWords: number = MAX_CHUNK_WORDS): string[] {
  // Better sentence splitting that handles quotes, dialogue, and edge cases
  // This regex matches:
  // 1. Sentences ending with .!? followed by optional closing quotes/parens
  // 2. Handles dialogue like: "Hello!" she said.
  // 3. Preserves quoted text as part of the sentence
  const sentenceRegex = /[^.!?]*(?:"[^"]*"[^.!?]*)*[.!?]+["')]*\s*|[^.!?]+$/g;
  const sentences = text.match(sentenceRegex) || [text];
  
  const chunks: string[] = [];
  let currentChunk: string[] = [];
  let currentWordCount = 0;

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    
    const sentenceWords = trimmed.split(/\s+/).filter(w => w.length > 0);
    const sentenceWordCount = sentenceWords.length;

    if (currentWordCount + sentenceWordCount > maxWords && currentChunk.length > 0) {
      chunks.push(currentChunk.join(' '));
      currentChunk = [trimmed];
      currentWordCount = sentenceWordCount;
    } else {
      currentChunk.push(trimmed);
      currentWordCount += sentenceWordCount;
    }
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join(' '));
  }

  return chunks.filter(c => c.trim().length > 0);
}

// Voice quality scoring for cross-browser TTS improvement
// Higher scores = more natural-sounding voices
function getVoiceQualityScore(voice: SpeechSynthesisVoice): number {
  let score = 0;
  const name = voice.name.toLowerCase();
  const uri = voice.voiceURI.toLowerCase();
  
  // Premium/Enhanced voices (highest quality)
  if (name.includes('premium') || name.includes('enhanced') || name.includes('neural')) {
    score += 100;
  }
  
  // Google voices (high quality, available on Chrome)
  if (name.includes('google') || uri.includes('google')) {
    score += 80;
  }
  
  // Apple voices (high quality on Safari/macOS)
  if (name.includes('samantha') || name.includes('alex') || name.includes('karen') || 
      name.includes('daniel') || name.includes('moira') || name.includes('tessa') ||
      name.includes('fiona') || name.includes('veena')) {
    score += 75;
  }
  
  // Microsoft natural voices (good quality)
  if (name.includes('natural') || name.includes('online') || uri.includes('natural')) {
    score += 70;
  }
  
  // Microsoft Edge voices (decent quality)
  if (name.includes('microsoft') && (name.includes('aria') || name.includes('guy') || 
      name.includes('jenny') || name.includes('christopher'))) {
    score += 60;
  }
  
  // Local voices are generally better than network voices for consistency
  if (voice.localService) {
    score += 20;
  }
  
  // US/UK English preferred for clarity
  if (voice.lang === 'en-US' || voice.lang === 'en-GB') {
    score += 10;
  }
  
  // Penalize known robotic voices
  if (name.includes('espeak') || name.includes('festival') || uri.includes('espeak')) {
    score -= 50;
  }
  
  // Penalize Microsoft Desktop voices (often robotic on older systems)
  if (name.includes('microsoft') && (name.includes('zira') || name.includes('david') || name.includes('mark'))) {
    score -= 20;
  }
  
  // Default fallback voices tend to be lower quality
  if (name.includes('default')) {
    score -= 10;
  }
  
  return score;
}

// Select the best available voice for natural speech
function selectBestVoice(voices: SpeechSynthesisVoice[], preferredVoiceId?: string): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  
  // If user specified a voice, try to find it
  if (preferredVoiceId && preferredVoiceId !== 'default') {
    const preferred = voices.find(v => 
      v.name.includes(preferredVoiceId) || v.voiceURI.includes(preferredVoiceId)
    );
    if (preferred) return preferred;
  }
  
  // Sort by quality score and return best
  const scored = voices.map(v => ({ voice: v, score: getVoiceQualityScore(v) }));
  scored.sort((a, b) => b.score - a.score);
  
  console.log('[TTS] Voice selection:', scored.slice(0, 5).map(s => `${s.voice.name}: ${s.score}`));
  
  return scored[0]?.voice || null;
}

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [speed, setSpeed] = useState(1.0);
  const [totalWords, setTotalWords] = useState(0);
  const [smoothProgress, setSmoothProgress] = useState(0);
  const [estimatedWordIndex, setEstimatedWordIndex] = useState<number>(-1);
  
  const fullTextRef = useRef<string>('');
  const fullWordsRef = useRef<string[]>([]);
  const chunksRef = useRef<string[]>([]);
  const currentChunkIndexRef = useRef<number>(0);
  const chunkWordOffsetsRef = useRef<number[]>([]);
  const currentVoiceRef = useRef<string | undefined>();
  const currentRateRef = useRef<number>(1.0);
  const progressTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const pauseStartRef = useRef<number>(0);
  const totalPausedRef = useRef<number>(0);
  const chunkStartTimeRef = useRef<number>(0);
  const isSpeakingRef = useRef(false);
  const isPausedRef = useRef(false);
  const isStoppedRef = useRef(false);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Load voices and select best quality voice automatically
  useEffect(() => {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const availableVoices = window.speechSynthesis.getVoices();
        // Include all English voices
        const englishVoices = availableVoices.filter(v => v.lang.startsWith('en'));
        setVoices(englishVoices);
        
        // Auto-select best voice for natural speech
        const bestVoice = selectBestVoice(englishVoices);
        if (bestVoice) {
          setSelectedVoice(bestVoice);
          console.log('[TTS] Auto-selected voice:', bestVoice.name, `(${bestVoice.lang})`);
        }
      };
      
      // Firefox and Safari need a delay for voices to load
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
      
      // Fallback for browsers that don't fire onvoiceschanged reliably
      setTimeout(loadVoices, 100);
      setTimeout(loadVoices, 500);
    }
  }, []);

  const speakChunk = useCallback((chunkIndex: number) => {
    if (!('speechSynthesis' in window)) return;
    if (isStoppedRef.current) return;
    
    const chunks = chunksRef.current;
    if (chunkIndex >= chunks.length) {
      // All chunks done
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setCurrentWordIndex(-1);
      setSmoothProgress(100);
      setTimeout(() => setSmoothProgress(0), 300);
      if (progressTimerRef.current) {
        cancelAnimationFrame(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      return;
    }

    currentChunkIndexRef.current = chunkIndex;
    const chunkText = chunks[chunkIndex];
    const chunkWordOffset = chunkWordOffsetsRef.current[chunkIndex] || 0;
    
    const utterance = new SpeechSynthesisUtterance(chunkText);
    utterance.rate = currentRateRef.current;
    utterance.pitch = 1;
    
    // Set voice - use best quality voice selection
    const voiceId = currentVoiceRef.current;
    const bestVoice = selectBestVoice(voices, voiceId);
    if (bestVoice) {
      utterance.voice = bestVoice;
    }

    utterance.onstart = () => {
      chunkStartTimeRef.current = Date.now();
      if (chunkIndex === 0) {
        startTimeRef.current = Date.now();
        totalPausedRef.current = 0;
      }
      setIsSpeaking(true);
      isSpeakingRef.current = true;
      setCurrentWordIndex(chunkWordOffset);
    };

    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        const textUpToWord = chunkText.substring(0, event.charIndex);
        const wordsBeforeCurrent = textUpToWord.split(/\s+/).filter(w => w.length > 0).length;
        setCurrentWordIndex(chunkWordOffset + wordsBeforeCurrent);
      }
    };

    utterance.onend = () => {
      if (!isStoppedRef.current) {
        // Speak next chunk
        speakChunk(chunkIndex + 1);
      }
    };

    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.error('Speech error:', e.error);
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        setIsPaused(false);
        isPausedRef.current = false;
        setCurrentWordIndex(-1);
        setSmoothProgress(0);
      }
    };

    window.speechSynthesis.speak(utterance);
  }, [voices]);

  // Progress update loop - use setInterval for reliable state updates
  const updateProgress = useCallback(() => {
    if (!isSpeakingRef.current) return;
    if (isPausedRef.current) return;
    
    const fullWordCount = fullWordsRef.current.length;
    const currentIdx = currentChunkIndexRef.current;
    const chunkOffset = chunkWordOffsetsRef.current[currentIdx] || 0;
    const chunks = chunksRef.current;
    const currentChunkWords = chunks[currentIdx]?.split(/\s+/).filter(w => w.length > 0).length || 0;
    
    // Estimate progress within current chunk
    const elapsed = Date.now() - chunkStartTimeRef.current;
    const baseWPM = 150;
    const adjustedRate = Math.pow(currentRateRef.current, 0.7);
    const estimatedChunkMs = (currentChunkWords / baseWPM) * 60 * 1000 / adjustedRate;
    const chunkProgress = Math.min(elapsed / estimatedChunkMs, 1);
    
    const wordsCompleted = chunkOffset + (currentChunkWords * chunkProgress);
    const overallProgress = fullWordCount > 0 ? (wordsCompleted / fullWordCount) * 100 : 0;
    
    setSmoothProgress(Math.min(overallProgress, 99));
    // Update estimated word index for paragraph tracking
    setEstimatedWordIndex(Math.floor(wordsCompleted));
  }, []);

  // Start/stop progress interval
  useEffect(() => {
    let intervalId: number | null = null;
    
    if (isSpeaking && !isPaused) {
      // Update every 100ms for responsive UI updates
      intervalId = window.setInterval(updateProgress, 100);
    }
    
    return () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [isSpeaking, isPaused, updateProgress]);

  const speak = useCallback((text: string, voiceId?: string, rate: number = 1.0) => {
    if (!('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel();
    isStoppedRef.current = false;
    
    fullTextRef.current = text;
    currentVoiceRef.current = voiceId;
    currentRateRef.current = rate;
    
    const fullWords = text.split(/\s+/).filter(w => w.length > 0);
    fullWordsRef.current = fullWords;
    setTotalWords(fullWords.length);
    
    // Chunk the text
    const chunks = chunkText(text);
    chunksRef.current = chunks;
    
    // Calculate word offsets for each chunk
    const offsets: number[] = [];
    let cumulative = 0;
    for (const chunk of chunks) {
      offsets.push(cumulative);
      cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
    }
    chunkWordOffsetsRef.current = offsets;
    
    setCurrentWordIndex(0);
    setEstimatedWordIndex(0);
    setSmoothProgress(0);
    setIsPaused(false);
    
    // Start speaking first chunk (progress updates handled by useEffect interval)
    speakChunk(0);
  }, [speakChunk]);

  const pause = useCallback(() => {
    if ('speechSynthesis' in window && isSpeaking && !isPaused) {
      window.speechSynthesis.pause();
      setIsPaused(true);
      isPausedRef.current = true;
      pauseStartRef.current = Date.now();
    }
  }, [isSpeaking, isPaused]);

  const resume = useCallback(() => {
    if ('speechSynthesis' in window && isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
      isPausedRef.current = false;
      totalPausedRef.current += Date.now() - pauseStartRef.current;
    }
  }, [isPaused]);

  const stop = useCallback(() => {
    if ('speechSynthesis' in window) {
      isStoppedRef.current = true;
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setCurrentWordIndex(-1);
      setEstimatedWordIndex(-1);
      setSmoothProgress(0);
    }
  }, []);

  const toggle = useCallback((text: string, voiceId?: string) => {
    if (isSpeaking && !isPaused) {
      pause();
    } else if (isPaused) {
      resume();
    } else {
      speak(text, voiceId, speed);
    }
  }, [isSpeaking, isPaused, pause, resume, speak, speed]);

  const changeSpeed = useCallback((newSpeed: number) => {
    setSpeed(newSpeed);
    if (isSpeaking && fullTextRef.current) {
      // Restart from current position with new speed
      const currentOffset = chunkWordOffsetsRef.current[currentChunkIndexRef.current] || 0;
      stop();
      setTimeout(() => {
        const remainingText = fullWordsRef.current.slice(currentOffset).join(' ');
        if (remainingText.trim()) {
          currentRateRef.current = newSpeed;
          
          // Re-chunk remaining text
          const chunks = chunkText(remainingText);
          chunksRef.current = chunks;
          
          const offsets: number[] = [];
          let cumulative = currentOffset;
          for (const chunk of chunks) {
            offsets.push(cumulative);
            cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
          }
          chunkWordOffsetsRef.current = offsets;
          
          isStoppedRef.current = false;
          speakChunk(0);
        }
      }, 100);
    }
  }, [isSpeaking, speed, stop, speakChunk]);

  const skipForward = useCallback(() => {
    if (!isSpeaking || !fullTextRef.current) return;
    
    const wordsPerSecond = 150 / 60;
    const adjustedRate = Math.pow(speed, 0.7);
    const wordsToSkip = Math.floor(wordsPerSecond * adjustedRate * 10);
    
    const fullWords = fullWordsRef.current;
    const currentOffset = chunkWordOffsetsRef.current[currentChunkIndexRef.current] || 0;
    const newPos = Math.min(currentOffset + wordsToSkip, fullWords.length - 1);
    
    const remainingText = fullWords.slice(newPos).join(' ');
    if (remainingText.trim()) {
      stop();
      setTimeout(() => {
        const chunks = chunkText(remainingText);
        chunksRef.current = chunks;
        
        const offsets: number[] = [];
        let cumulative = newPos;
        for (const chunk of chunks) {
          offsets.push(cumulative);
          cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
        }
        chunkWordOffsetsRef.current = offsets;
        
        isStoppedRef.current = false;
        setEstimatedWordIndex(newPos);
        setSmoothProgress((newPos / fullWords.length) * 100);
        speakChunk(0);
      }, 50);
    }
  }, [isSpeaking, speed, stop, speakChunk]);

  const skipBackward = useCallback(() => {
    if (!isSpeaking || !fullTextRef.current) return;
    
    const wordsPerSecond = 150 / 60;
    const adjustedRate = Math.pow(speed, 0.7);
    const wordsToSkip = Math.floor(wordsPerSecond * adjustedRate * 10);
    
    const fullWords = fullWordsRef.current;
    const currentOffset = chunkWordOffsetsRef.current[currentChunkIndexRef.current] || 0;
    const newPos = Math.max(currentOffset - wordsToSkip, 0);
    
    const remainingText = fullWords.slice(newPos).join(' ');
    if (remainingText.trim()) {
      stop();
      setTimeout(() => {
        const chunks = chunkText(remainingText);
        chunksRef.current = chunks;
        
        const offsets: number[] = [];
        let cumulative = newPos;
        for (const chunk of chunks) {
          offsets.push(cumulative);
          cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
        }
        chunkWordOffsetsRef.current = offsets;
        
        isStoppedRef.current = false;
        setEstimatedWordIndex(newPos);
        setSmoothProgress((newPos / fullWords.length) * 100);
        speakChunk(0);
      }, 50);
    }
  }, [isSpeaking, speed, stop, speakChunk, updateProgress]);

  // Speak from a specific text position (find the text and start from there)
  const speakFromPosition = useCallback((fullText: string, selectedText: string, voiceId?: string, rate: number = 1.0) => {
    if (!('speechSynthesis' in window)) return;
    
    // Find where the selected text starts in the full text
    const searchText = selectedText.trim();
    const textIndex = fullText.indexOf(searchText);
    
    if (textIndex === -1) {
      // Fallback: just start from beginning
      speak(fullText, voiceId, rate);
      return;
    }
    
    // Calculate word position
    const textBefore = fullText.substring(0, textIndex);
    const wordsBefore = textBefore.split(/\s+/).filter(w => w.length > 0).length;
    
    // Get remaining text from that position
    const fullWords = fullText.split(/\s+/).filter(w => w.length > 0);
    const remainingText = fullWords.slice(wordsBefore).join(' ');
    
    if (!remainingText.trim()) {
      speak(fullText, voiceId, rate);
      return;
    }
    
    window.speechSynthesis.cancel();
    isStoppedRef.current = false;
    
    fullTextRef.current = fullText;
    currentVoiceRef.current = voiceId;
    currentRateRef.current = rate;
    fullWordsRef.current = fullWords;
    setTotalWords(fullWords.length);
    
    // Chunk the remaining text
    const chunks = chunkText(remainingText);
    chunksRef.current = chunks;
    
    // Calculate word offsets starting from wordsBefore
    const offsets: number[] = [];
    let cumulative = wordsBefore;
    for (const chunk of chunks) {
      offsets.push(cumulative);
      cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
    }
    chunkWordOffsetsRef.current = offsets;
    
    setCurrentWordIndex(wordsBefore);
    setEstimatedWordIndex(wordsBefore);
    setSmoothProgress((wordsBefore / fullWords.length) * 100);
    setIsPaused(false);
    
    speakChunk(0);
  }, [speak, speakChunk]);

  return { 
    isSpeaking, 
    isPaused,
    currentWordIndex,
    estimatedWordIndex,
    voices, 
    speak, 
    pause,
    resume,
    stop, 
    toggle,
    speed,
    changeSpeed,
    skipForward,
    skipBackward,
    speakFromPosition,
    progress: Math.round(smoothProgress),
    totalWords,
  };
}
