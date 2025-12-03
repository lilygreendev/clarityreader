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
  const pausedAtWordRef = useRef<number>(-1);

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
  }, []);

  const speak = useCallback((text: string, voiceId?: string, rate: number = 1.0, startFromWord: number = 0) => {
    if (!('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel();
    
    currentTextRef.current = text;
    currentVoiceRef.current = voiceId;
    
    // Split text into words for tracking
    const allWords = text.split(/\s+/).filter(w => w.length > 0);
    setTotalWords(allWords.length);
    
    // If resuming from a specific word, rebuild the text from that point
    let textToSpeak = text;
    let wordOffset = 0;
    
    if (startFromWord > 0 && startFromWord < allWords.length) {
      // Find character position of the startFromWord
      let charPos = 0;
      let wordCount = 0;
      const words = text.split(/(\s+)/);
      for (const part of words) {
        if (part.trim().length > 0) {
          if (wordCount >= startFromWord) break;
          wordCount++;
        }
        charPos += part.length;
      }
      textToSpeak = text.substring(charPos).trim();
      wordOffset = startFromWord;
    }
    
    setCurrentWordIndex(wordOffset);
    setIsPaused(false);
    
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = rate;
    utterance.pitch = 1;
    
    // Set voice
    if (voiceId && voiceId !== 'default') {
      const selectedVoice = voices.find(v => v.name.includes(voiceId) || v.voiceURI.includes(voiceId));
      if (selectedVoice) utterance.voice = selectedVoice;
    }
    
    utterance.onstart = () => {
      setIsSpeaking(true);
      setIsPaused(false);
    };
    
    // Track word boundaries
    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        const textUpToWord = textToSpeak.substring(0, event.charIndex);
        const wordsBeforeCurrent = textUpToWord.split(/\s+/).filter(w => w.length > 0).length;
        const newIndex = wordOffset + wordsBeforeCurrent;
        setCurrentWordIndex(newIndex);
      }
    };
    
    utterance.onend = () => {
      setIsSpeaking(false);
      setCurrentWordIndex(-1);
      pausedAtWordRef.current = -1;
    };
    
    utterance.onerror = (e) => {
      if (e.error !== 'interrupted') {
        setIsSpeaking(false);
        setCurrentWordIndex(-1);
      }
    };
    
    window.speechSynthesis.speak(utterance);
  }, [voices]);

  const pause = useCallback(() => {
    if ('speechSynthesis' in window && isSpeaking && !isPaused) {
      window.speechSynthesis.pause();
      setIsPaused(true);
      pausedAtWordRef.current = currentWordIndex;
    }
  }, [isSpeaking, isPaused, currentWordIndex]);

  const resume = useCallback(() => {
    if ('speechSynthesis' in window && isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    }
  }, [isPaused]);

  const stop = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPaused(false);
      setCurrentWordIndex(-1);
      pausedAtWordRef.current = -1;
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
    if (isSpeaking && currentTextRef.current) {
      const resumeFrom = currentWordIndex;
      stop();
      setTimeout(() => {
        speak(currentTextRef.current, currentVoiceRef.current, newSpeed, resumeFrom);
      }, 100);
    }
  }, [isSpeaking, currentWordIndex, speak, stop]);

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
