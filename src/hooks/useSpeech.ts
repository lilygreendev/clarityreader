import { useState, useCallback, useRef, useEffect } from 'react';

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speed, setSpeed] = useState(1.0);
  const [totalWords, setTotalWords] = useState(0);
  const [smoothProgress, setSmoothProgress] = useState(0);
  
  const currentTextRef = useRef<string>('');
  const fullTextRef = useRef<string>('');
  const currentVoiceRef = useRef<string | undefined>();
  const wordsRef = useRef<string[]>([]);
  const fullWordsRef = useRef<string[]>([]);
  const wordOffsetRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const pauseStartRef = useRef<number>(0);
  const totalPausedRef = useRef<number>(0);
  const estimatedDurationRef = useRef<number>(0);
  const isSpeakingRef = useRef(false);
  const isPausedRef = useRef(false);

  // Keep refs in sync with state
  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const availableVoices = window.speechSynthesis.getVoices();
        const goodVoices = availableVoices.filter(v => 
          v.lang.startsWith('en') && 
          (v.name.includes('Google') || v.name.includes('Microsoft') || v.name.includes('Samantha') || v.localService === false)
        );
        setVoices(goodVoices.length > 0 ? goodVoices : availableVoices.filter(v => v.lang.startsWith('en')));
      };
      
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    
    return () => {
      if (timerRef.current) cancelAnimationFrame(timerRef.current);
      if (progressTimerRef.current) cancelAnimationFrame(progressTimerRef.current);
    };
  }, []);

  const speakFromOffset = useCallback((text: string, voiceId?: string, rate: number = 1.0, isSkip: boolean = false, skipOffset: number = 0) => {
    if (!('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel();
    if (timerRef.current) {
      cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    if (progressTimerRef.current) {
      cancelAnimationFrame(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    
    currentTextRef.current = text;
    currentVoiceRef.current = voiceId;
    
    // Split text into words
    const words = text.split(/\s+/).filter(w => w.length > 0);
    wordsRef.current = words;
    
    // For initial speak, store the full text
    if (!isSkip) {
      fullTextRef.current = text;
      fullWordsRef.current = words;
      wordOffsetRef.current = 0;
      setTotalWords(words.length);
      setCurrentWordIndex(0);
      setSmoothProgress(0);
    } else {
      wordOffsetRef.current = skipOffset;
      setCurrentWordIndex(skipOffset);
      const fullWordCount = fullWordsRef.current.length;
      setSmoothProgress(fullWordCount > 0 ? (skipOffset / fullWordCount) * 100 : 0);
    }
    
    const wordCount = words.length;
    setIsPaused(false);
    totalPausedRef.current = 0;
    
    // Estimate duration: ~150 WPM at rate=1, adjusted for speech rate
    // Speech rate is not linear - rate=2 is roughly 1.5x faster, rate=0.5 is ~0.7x slower
    const baseWPM = 150;
    const adjustedRate = Math.pow(rate, 0.7); // Non-linear adjustment
    const estimatedMs = (wordCount / baseWPM) * 60 * 1000 / adjustedRate;
    estimatedDurationRef.current = estimatedMs;
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.pitch = 1;
    
    // Set voice
    if (voiceId && voiceId !== 'default') {
      const selectedVoice = voices.find(v => v.name.includes(voiceId) || v.voiceURI.includes(voiceId));
      if (selectedVoice) utterance.voice = selectedVoice;
    }
    
    let boundarySupported = false;
    
    // Smooth progress animation - accounts for word offset from skips
    const updateProgress = () => {
      if (!isSpeakingRef.current) return;
      
      if (isPausedRef.current) {
        progressTimerRef.current = requestAnimationFrame(updateProgress);
        return;
      }
      
      const elapsed = Date.now() - startTimeRef.current - totalPausedRef.current;
      const localProgress = Math.min((elapsed / estimatedDurationRef.current) * 100, 99);
      
      // Calculate global progress accounting for offset
      const fullWordCount = fullWordsRef.current.length;
      const localWordCount = wordCount;
      const offsetPercent = fullWordCount > 0 ? (wordOffsetRef.current / fullWordCount) * 100 : 0;
      const localContribution = fullWordCount > 0 ? (localWordCount / fullWordCount) * localProgress : localProgress;
      
      setSmoothProgress(offsetPercent + localContribution);
      
      if (isSpeakingRef.current) {
        progressTimerRef.current = requestAnimationFrame(updateProgress);
      }
    };
    
    // Word tracking by timer (fallback)
    const msPerWord = estimatedMs / wordCount;
    
    const updateWordByTimer = () => {
      if (!isSpeakingRef.current) return;
      
      if (isPausedRef.current) {
        timerRef.current = requestAnimationFrame(updateWordByTimer);
        return;
      }
      
      const elapsed = Date.now() - startTimeRef.current - totalPausedRef.current;
      const localWordIndex = Math.min(
        Math.floor(elapsed / msPerWord),
        wordCount - 1
      );
      
      // Set global word index accounting for offset
      setCurrentWordIndex(wordOffsetRef.current + localWordIndex);
      
      if (localWordIndex < wordCount - 1 && isSpeakingRef.current) {
        timerRef.current = requestAnimationFrame(updateWordByTimer);
      }
    };
    
    utterance.onstart = () => {
      setIsSpeaking(true);
      isSpeakingRef.current = true;
      setIsPaused(false);
      isPausedRef.current = false;
      startTimeRef.current = Date.now();
      totalPausedRef.current = 0;
      
      // Start smooth progress animation
      progressTimerRef.current = requestAnimationFrame(updateProgress);
      
      // Start timer-based word tracking as fallback
      if (!boundarySupported) {
        timerRef.current = requestAnimationFrame(updateWordByTimer);
      }
    };
    
    // Track word boundaries (native support - more accurate)
    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        boundarySupported = true;
        // Cancel timer since native support works
        if (timerRef.current) {
          cancelAnimationFrame(timerRef.current);
          timerRef.current = null;
        }
        
        const textUpToWord = text.substring(0, event.charIndex);
        const wordsBeforeCurrent = textUpToWord.split(/\s+/).filter(w => w.length > 0).length;
        // Set global word index accounting for offset
        setCurrentWordIndex(wordOffsetRef.current + wordsBeforeCurrent);
      }
    };
    
    utterance.onend = () => {
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setCurrentWordIndex(-1);
      setSmoothProgress(100);
      setTimeout(() => setSmoothProgress(0), 300);
      
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
      }
      if (progressTimerRef.current) {
        cancelAnimationFrame(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
    
    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        setIsPaused(false);
        isPausedRef.current = false;
        setCurrentWordIndex(-1);
        setSmoothProgress(0);
      }
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
      }
      if (progressTimerRef.current) {
        cancelAnimationFrame(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
    
    window.speechSynthesis.speak(utterance);
  }, [voices]);

  // Public speak function - starts fresh
  const speak = useCallback((text: string, voiceId?: string, rate: number = 1.0) => {
    speakFromOffset(text, voiceId, rate, false, 0);
  }, [speakFromOffset]);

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
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setCurrentWordIndex(-1);
      setSmoothProgress(0);
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
      }
      if (progressTimerRef.current) {
        cancelAnimationFrame(progressTimerRef.current);
        progressTimerRef.current = null;
      }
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
    // Speed changes require restarting speech
    if (isSpeaking && currentTextRef.current) {
      stop();
      setTimeout(() => {
        speak(currentTextRef.current, currentVoiceRef.current, newSpeed);
      }, 100);
    }
  }, [isSpeaking, speak, stop]);

  // Skip forward by ~10 seconds worth of words
  const skipForward = useCallback(() => {
    if (!isSpeaking || !fullTextRef.current) return;
    
    const wordsPerSecond = 150 / 60; // ~2.5 words per second at rate 1
    const adjustedRate = Math.pow(speed, 0.7);
    const wordsToSkip = Math.floor(wordsPerSecond * adjustedRate * 10); // 10 seconds
    
    const fullWords = fullWordsRef.current;
    const currentPos = currentWordIndex >= 0 ? currentWordIndex : wordOffsetRef.current;
    const newPos = Math.min(currentPos + wordsToSkip, fullWords.length - 1);
    
    // Restart from new position
    const newText = fullWords.slice(newPos).join(' ');
    if (newText.trim()) {
      stop();
      setTimeout(() => {
        speakFromOffset(newText, currentVoiceRef.current, speed, true, newPos);
      }, 50);
    }
  }, [isSpeaking, currentWordIndex, speed, speakFromOffset, stop]);

  // Skip backward by ~10 seconds worth of words
  const skipBackward = useCallback(() => {
    if (!isSpeaking || !fullTextRef.current) return;
    
    const wordsPerSecond = 150 / 60;
    const adjustedRate = Math.pow(speed, 0.7);
    const wordsToSkip = Math.floor(wordsPerSecond * adjustedRate * 10);
    
    const fullWords = fullWordsRef.current;
    const currentPos = currentWordIndex >= 0 ? currentWordIndex : wordOffsetRef.current;
    const newPos = Math.max(currentPos - wordsToSkip, 0);
    
    // Restart from new position
    const newText = fullWords.slice(newPos).join(' ');
    if (newText.trim()) {
      stop();
      setTimeout(() => {
        speakFromOffset(newText, currentVoiceRef.current, speed, true, newPos);
      }, 50);
    }
  }, [isSpeaking, currentWordIndex, speed, speakFromOffset, stop]);

  // Use smooth progress for display, word-based for accuracy
  const progress = totalWords > 0 && currentWordIndex >= 0 
    ? Math.round((currentWordIndex / totalWords) * 100) 
    : 0;

  return { 
    isSpeaking, 
    isPaused,
    currentWordIndex, 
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
    progress: Math.round(smoothProgress),
    totalWords,
  };
}
