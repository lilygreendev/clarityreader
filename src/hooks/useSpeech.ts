import { useState, useCallback, useRef, useEffect } from 'react';

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speed, setSpeed] = useState(1.0);
  const [totalWords, setTotalWords] = useState(0);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const wordsRef = useRef<string[]>([]);
  const currentTextRef = useRef<string>('');
  const currentVoiceRef = useRef<string | undefined>();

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

  const speak = useCallback((text: string, voiceId?: string, rate: number = 1.0) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      
      currentTextRef.current = text;
      currentVoiceRef.current = voiceId;
      
      // Store all words for highlighting
      wordsRef.current = text.split(/\s+/).filter(w => w.length > 0);
      setTotalWords(wordsRef.current.length);
      setCurrentWordIndex(0);
      
      // Split into chunks for better performance with long text
      const maxChunkLength = 200;
      const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
      let currentChunk = '';
      const chunks: string[] = [];
      
      for (const sentence of sentences) {
        if (currentChunk.length + sentence.length > maxChunkLength && currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = sentence;
        } else {
          currentChunk += ' ' + sentence;
        }
      }
      if (currentChunk.trim()) chunks.push(currentChunk.trim());
      
      let chunkIndex = 0;
      let globalWordIndex = 0;
      
      const speakChunk = () => {
        if (chunkIndex >= chunks.length) {
          setIsSpeaking(false);
          setCurrentWordIndex(-1);
          return;
        }
        
        const chunkText = chunks[chunkIndex];
        const chunkWords = chunkText.split(/\s+/).filter(w => w.length > 0);
        const chunkStartWordIndex = globalWordIndex;
        
        const utterance = new SpeechSynthesisUtterance(chunkText);
        utterance.rate = rate;
        utterance.pitch = 1;
        
        // Set voice if specified
        if (voiceId && voiceId !== 'default') {
          const selectedVoice = voices.find(v => v.name.includes(voiceId) || v.voiceURI.includes(voiceId));
          if (selectedVoice) utterance.voice = selectedVoice;
        }
        
        utterance.onstart = () => setIsSpeaking(true);
        
        // Track word boundaries for highlighting
        utterance.onboundary = (event) => {
          if (event.name === 'word') {
            // Calculate word index within the chunk based on character position
            const textUpToWord = chunkText.substring(0, event.charIndex);
            const wordsBeforeCurrent = textUpToWord.split(/\s+/).filter(w => w.length > 0).length;
            const newIndex = chunkStartWordIndex + wordsBeforeCurrent;
            setCurrentWordIndex(newIndex);
          }
        };
        
        utterance.onend = () => {
          globalWordIndex += chunkWords.length;
          chunkIndex++;
          speakChunk();
        };
        
        utterance.onerror = () => {
          setIsSpeaking(false);
          setCurrentWordIndex(-1);
        };
        
        utteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      };
      
      speakChunk();
    }
  }, [voices]);

  const stop = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setCurrentWordIndex(-1);
    }
  }, []);

  const toggle = useCallback((text: string, voiceId?: string) => {
    if (isSpeaking) {
      stop();
    } else {
      speak(text, voiceId, speed);
    }
  }, [isSpeaking, speak, stop, speed]);

  const changeSpeed = useCallback((newSpeed: number) => {
    setSpeed(newSpeed);
    // If currently speaking, restart with new speed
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
    currentWordIndex, 
    voices, 
    speak, 
    stop, 
    toggle,
    speed,
    changeSpeed,
    progress,
    totalWords,
  };
}
