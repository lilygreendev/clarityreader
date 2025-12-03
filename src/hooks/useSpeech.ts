import { useState, useCallback, useRef, useEffect } from 'react';

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speed, setSpeed] = useState(1.0);
  const [totalWords, setTotalWords] = useState(0);
  
  const currentTextRef = useRef<string>('');
  const currentVoiceRef = useRef<string | undefined>();
  const wordsRef = useRef<string[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const pauseStartRef = useRef<number>(0);
  const totalPausedRef = useRef<number>(0);
  const speedRef = useRef<number>(1.0);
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
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
      }
    };
  }, []);

  const speak = useCallback((text: string, voiceId?: string, rate: number = 1.0) => {
    if (!('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel();
    if (timerRef.current) {
      cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    
    currentTextRef.current = text;
    currentVoiceRef.current = voiceId;
    speedRef.current = rate;
    
    // Split text into words
    const words = text.split(/\s+/).filter(w => w.length > 0);
    wordsRef.current = words;
    setTotalWords(words.length);
    setCurrentWordIndex(0);
    setIsPaused(false);
    totalPausedRef.current = 0;
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.pitch = 1;
    
    // Set voice
    if (voiceId && voiceId !== 'default') {
      const selectedVoice = voices.find(v => v.name.includes(voiceId) || v.voiceURI.includes(voiceId));
      if (selectedVoice) utterance.voice = selectedVoice;
    }
    
    let boundarySupported = false;
    const wordCount = words.length;
    // Average speaking rate: ~150 words per minute at 1x, so ~400ms per word
    const msPerWord = 400 / rate;
    
    const updateWordByTimer = () => {
      if (!isSpeakingRef.current) {
        return;
      }
      
      if (isPausedRef.current) {
        timerRef.current = requestAnimationFrame(updateWordByTimer);
        return;
      }
      
      const elapsed = Date.now() - startTimeRef.current - totalPausedRef.current;
      const estimatedWordIndex = Math.min(
        Math.floor(elapsed / msPerWord),
        wordCount - 1
      );
      
      setCurrentWordIndex(estimatedWordIndex);
      
      if (estimatedWordIndex < wordCount - 1 && isSpeakingRef.current) {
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
      
      // Start timer-based tracking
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
        setCurrentWordIndex(wordsBeforeCurrent);
      }
    };
    
    utterance.onend = () => {
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setCurrentWordIndex(-1);
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
      }
    };
    
    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        setIsPaused(false);
        isPausedRef.current = false;
        setCurrentWordIndex(-1);
      }
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
      }
    };
    
    window.speechSynthesis.speak(utterance);
  }, [voices]);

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
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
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
    progress,
    totalWords,
  };
}
