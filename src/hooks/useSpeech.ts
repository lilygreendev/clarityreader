import { useState, useCallback, useRef, useEffect } from 'react';

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        const availableVoices = window.speechSynthesis.getVoices();
        // Filter for good quality voices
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

  const speak = useCallback((text: string, voiceId?: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      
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
      
      const speakChunk = () => {
        if (chunkIndex >= chunks.length) {
          setIsSpeaking(false);
          return;
        }
        
        const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
        utterance.rate = 0.9;
        utterance.pitch = 1;
        
        // Set voice if specified
        if (voiceId && voiceId !== 'default') {
          const selectedVoice = voices.find(v => v.name.includes(voiceId) || v.voiceURI.includes(voiceId));
          if (selectedVoice) utterance.voice = selectedVoice;
        }
        
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => {
          chunkIndex++;
          speakChunk();
        };
        utterance.onerror = () => setIsSpeaking(false);
        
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
    }
  }, []);

  const toggle = useCallback((text: string, voiceId?: string) => {
    if (isSpeaking) {
      stop();
    } else {
      speak(text, voiceId);
    }
  }, [isSpeaking, speak, stop]);

  return { isSpeaking, voices, speak, stop, toggle };
}
