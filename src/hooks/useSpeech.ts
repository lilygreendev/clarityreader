import { toast } from 'sonner';
import { useState, useCallback, useRef, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

const MAX_CHUNK_WORDS = 150;
const MINIMAX_CHAR_LIMIT = 5000;

// MiniMax voice options
export const MINIMAX_VOICES = [
  { id: 'male-qn-qingse', name: 'Resonant Storyteller (Male, Warm)' },
  { id: 'female-chengshu', name: 'Warm & Soothing (Female, Grounded)' },
  { id: 'female-yujie', name: 'Crisp & Polished (Female, Articulate)' },
  { id: 'presenter_male', name: 'Smooth & Warm (Male, Polished)' },
];

function chunkText(text: string, maxWords: number = MAX_CHUNK_WORDS): string[] {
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

// Chunk text by character limit for MiniMax API
function chunkTextByChars(text: string, maxChars: number = MINIMAX_CHAR_LIMIT): string[] {
  if (text.length <= maxChars) return [text];
  
  const sentences = text.match(/[^.!?]*[.!?]+["')]*\s*|[^.!?]+$/g) || [text];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (current.length + trimmed.length + 1 > maxChars && current) {
      chunks.push(current);
      current = trimmed;
    } else {
      current = current ? current + ' ' + trimmed : trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function getVoiceTier(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  if (name.includes('premium')) return 4;
  if (name.includes('enhanced')) return 3;
  if (name.includes('siri')) return 2;
  return 1;
}

function getVoiceQualityScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  const uri = voice.voiceURI.toLowerCase();
  
  if (name.includes('neural') || name.includes('natural') || name.includes('premium')) return 100;
  if (name.includes('google') && name.includes('us')) return 95;
  if (name.includes('google') && name.includes('uk')) return 93;
  if (name.includes('google')) return 90;
  if (name.includes('microsoft') && (name.includes('aria') || name.includes('guy') || name.includes('jenny'))) return 88;
  if (name.includes('microsoft')) return 75;
  if (name.includes('samantha')) return 85;
  if (name.includes('alex')) return 82;
  if (name.includes('karen') || name.includes('daniel')) return 80;
  if (name.includes('moira') || name.includes('fiona')) return 78;
  if (name.includes('espeak') || uri.includes('espeak')) return 20;
  if (name.includes('mbrola')) return 25;
  if (name.includes('polly') || name.includes('joanna') || name.includes('matthew')) return 85;
  if (name.includes('zira') || name.includes('david')) return 50;
  if (name.includes('hazel') || name.includes('susan')) return 48;
  if (voice.lang === 'en-US') return 40;
  if (voice.lang === 'en-GB') return 38;
  if (voice.lang.startsWith('en')) return 35;
  return 30;
}

export const NO_VOICE_MESSAGE = 'No voice is available on this device';

/** The browser's speech engine, or null when this browser has none. */
export function getSynth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return null;
  const synth = (window as Window & { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  return synth && typeof synth.speak === 'function' ? synth : null;
}

const safeVoices = (): SpeechSynthesisVoice[] => {
  try { return getSynth()?.getVoices() ?? []; } catch { return []; }
};

function getBestEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const englishVoices = voices.filter(v => v.lang.startsWith('en'));
  if (englishVoices.length === 0) return null;
  const usVoices = englishVoices.filter(v => v.lang.startsWith('en-US'));
  const priorityVoices = usVoices.length > 0 ? usVoices : englishVoices;
  const sorted = [...priorityVoices].sort((a, b) => getVoiceQualityScore(b) - getVoiceQualityScore(a));
  return sorted[0] || null;
}

// Novelty, robotic, and joke voices to hide
const BLOCKED_VOICE_NAMES = [
  'albert', 'bad news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos',
  'good news', 'jester', 'organ', 'superstar', 'trinoids', 'whisper',
  'zarvox', 'fred', 'junior', 'kathy', 'princess', 'ralph', 'agnes',
  'bruce', 'vicki', 'victoria', 'grandma', 'grandpa', 'deranged',
  'hysterical', 'pipe organ', 'wobble', 'eddy', 'flo',
  'reed', 'rocko', 'sandy', 'shelley',
  'samantha', 'karen', 'aaron', 'nicky', 'arthur', 'martha', 'rishi', 'tessa',
  'espeak', 'mbrola',
];

function isNoveltyOrRoboticVoice(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  const uri = voice.voiceURI.toLowerCase();
  if (name.includes('espeak') || uri.includes('espeak')) return true;
  if (name.includes('mbrola') || uri.includes('mbrola')) return true;
  if (name.includes('default') && !name.includes('google')) return true;
  return BLOCKED_VOICE_NAMES.some(blocked => name.includes(blocked));
}

export function getVoiceAccent(voice: SpeechSynthesisVoice): string {
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();
  if (lang === 'en-us' || name.includes('(united states)')) return 'US';
  if (lang === 'en-gb' || name.includes('(united kingdom)')) return 'UK';
  if (lang === 'en-au' || name.includes('(australia)')) return 'AU';
  if (lang === 'en-in' || name.includes('(india)')) return 'IN';
  if (lang === 'en-ie' || name.includes('(ireland)') || name.includes('moira')) return 'IE';
  if (lang === 'en-za' || name.includes('(south africa)')) return 'ZA';
  if (lang === 'en-sg') return 'SG';
  if (lang === 'en-sc' || name.includes('fiona')) return 'SC';
  if (lang.startsWith('en')) return lang.replace('en-', '').toUpperCase() || 'EN';
  return lang.toUpperCase();
}

export type TTSEngine = 'minimax' | 'browser';

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speed, setSpeed] = useState(1.0);
  const [totalWords, setTotalWords] = useState(0);
  const [smoothProgress, setSmoothProgress] = useState(0);
  const [estimatedWordIndex, setEstimatedWordIndex] = useState<number>(-1);
  const [ttsEngine, setTtsEngine] = useState<TTSEngine>('minimax');
  const [minimaxVoice, setMinimaxVoice] = useState('female-chengshu');
  const [isLoading, setIsLoading] = useState(false);
  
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
  const bestVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const voicesLoadedRef = useRef(false);
  const startWatchRef = useRef<number | null>(null);
  const languageWarnedRef = useRef(false);
  
  // MiniMax audio refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioChunksRef = useRef<string[]>([]);
  const currentAudioChunkRef = useRef<number>(0);
  const audioBlobUrlsRef = useRef<string[]>([]);

  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);
  useEffect(() => { isPausedRef.current = isPaused; }, [isPaused]);

  // Load browser voices
  useEffect(() => {
    const synth = getSynth();
    if (!synth) return;
    
    const loadVoices = () => {
      const availableVoices = safeVoices();
      if (availableVoices.length === 0) return;
      const englishVoices = availableVoices.filter(v => v.lang.startsWith('en') && !isNoveltyOrRoboticVoice(v));
      // Sort: Premium > Enhanced > Siri > others, then by quality score
      const sortedVoices = [...englishVoices].sort((a, b) => {
        const tierA = getVoiceTier(a);
        const tierB = getVoiceTier(b);
        if (tierA !== tierB) return tierB - tierA;
        return getVoiceQualityScore(b) - getVoiceQualityScore(a);
      });
      setVoices(sortedVoices);
      const best = getBestEnglishVoice(availableVoices);
      if (best) {
        bestVoiceRef.current = best;
        console.log('Best browser TTS voice:', best.name, `(${best.lang})`);
      }
      voicesLoadedRef.current = true;
    };
    
    loadVoices();
    synth.onvoiceschanged = loadVoices;
    const timeoutId = setTimeout(loadVoices, 500);
    return () => clearTimeout(timeoutId);
  }, []);

  // Cleanup audio blob URLs on unmount
  useEffect(() => {
    return () => {
      audioBlobUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  const getVoiceForUtterance = useCallback((voiceId?: string): SpeechSynthesisVoice | null => {
    const availableVoices = safeVoices();
    if (voiceId && voiceId !== 'default') {
      // Match by exact name first, then by partial match
      const selectedVoice = availableVoices.find(v => v.name === voiceId) 
        || availableVoices.find(v => v.name.includes(voiceId) || v.voiceURI.includes(voiceId));
      if (selectedVoice) return selectedVoice;
    }
    if (bestVoiceRef.current) return bestVoiceRef.current;
    return getBestEnglishVoice(availableVoices);
  }, []);

  // ─── MiniMax TTS ────────────────────────────────────────────
  const playMinimaxChunk = useCallback(async (chunkIndex: number, textChunks: string[]) => {
    if (isStoppedRef.current || chunkIndex >= textChunks.length) {
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setIsLoading(false);
      setSmoothProgress(chunkIndex >= textChunks.length ? 100 : 0);
      setTimeout(() => setSmoothProgress(0), 300);
      return;
    }

    currentAudioChunkRef.current = chunkIndex;
    const chunkOffset = chunkWordOffsetsRef.current[chunkIndex] || 0;
    setCurrentWordIndex(chunkOffset);

    try {
      setIsLoading(true);
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      
      // Get the user's JWT for authenticated TTS access
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setIsLoading(false);
        setTtsEngine('browser');
        speakBrowserChunk(chunkIndex);
        return;
      }
      const authToken = session.access_token;
      
      const response = await fetch(`${supabaseUrl}/functions/v1/minimax-tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          text: textChunks[chunkIndex],
          voice_id: minimaxVoice,
          speed: currentRateRef.current,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`MiniMax API error: ${errText}`);
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        throw new Error('Empty audio response');
      }

      const url = URL.createObjectURL(blob);
      audioBlobUrlsRef.current.push(url);

      const audio = new Audio(url);
      audioRef.current = audio;

      audio.onplay = () => {
        setIsLoading(false);
        setIsSpeaking(true);
        isSpeakingRef.current = true;
        chunkStartTimeRef.current = Date.now();
      };

      audio.onended = () => {
        if (!isStoppedRef.current) {
          playMinimaxChunk(chunkIndex + 1, textChunks);
        }
      };

      audio.onerror = (e) => {
        console.error('Audio playback error:', e);
        setIsLoading(false);
        // Fallback to browser TTS for this chunk
        console.warn('Falling back to browser TTS');
        setTtsEngine('browser');
        speakBrowserChunk(chunkIndex);
      };

      await audio.play();
    } catch (err) {
      console.error('MiniMax TTS error:', err);
      setIsLoading(false);
      // Fallback to browser TTS
      console.warn('MiniMax failed, falling back to browser TTS');
      setTtsEngine('browser');
      speakBrowserChunk(chunkIndex);
    }
  }, [minimaxVoice]);

  // ─── Browser TTS ────────────────────────────────────────────
  // Speech could not start or carry on: reset the controls and say why.
  const failSpeech = useCallback((message: string) => {
    if (startWatchRef.current) { clearTimeout(startWatchRef.current); startWatchRef.current = null; }
    isStoppedRef.current = true;
    try { getSynth()?.cancel(); } catch { /* nothing to cancel */ }
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    setIsPaused(false);
    isPausedRef.current = false;
    setIsLoading(false);
    setCurrentWordIndex(-1);
    setEstimatedWordIndex(-1);
    setSmoothProgress(0);
    toast.error(message, { id: 'speech-problem', duration: 8000 });
  }, []);

  const speakBrowserChunk = useCallback((chunkIndex: number) => {
    if (isStoppedRef.current) return;
    const synth = getSynth();
    if (!synth) { failSpeech(NO_VOICE_MESSAGE); return; }
    
    const chunks = chunksRef.current;
    if (chunkIndex >= chunks.length) {
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      setCurrentWordIndex(-1);
      setSmoothProgress(100);
      setTimeout(() => setSmoothProgress(0), 300);
      return;
    }

    currentChunkIndexRef.current = chunkIndex;
    const chunkTextContent = chunks[chunkIndex];
    const chunkWordOffset = chunkWordOffsetsRef.current[chunkIndex] || 0;
    
    const utterance = new SpeechSynthesisUtterance(chunkTextContent);
    utterance.rate = Math.max(0.5, Math.min(2.0, currentRateRef.current));
    utterance.pitch = 1;
    utterance.lang = 'en-US';
    
    const voice = getVoiceForUtterance(currentVoiceRef.current);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-US';
    }

    const installed = safeVoices();
    if (installed.length > 0 && !voice && !languageWarnedRef.current) {
      // Voices exist, but none of them reads English.
      languageWarnedRef.current = true;
      toast.warning('No English voice is available on this device, so listening may sound wrong or stay silent.', { id: 'speech-language', duration: 8000 });
    }
    if (startWatchRef.current) clearTimeout(startWatchRef.current);
    if (installed.length === 0) {
      // Some browsers list no voices and still speak, so give this one a moment to start.
      startWatchRef.current = window.setTimeout(() => {
        startWatchRef.current = null;
        if (!isSpeakingRef.current && !isStoppedRef.current && safeVoices().length === 0) failSpeech(NO_VOICE_MESSAGE);
      }, 2500);
    }

    utterance.onstart = () => {
      if (startWatchRef.current) { clearTimeout(startWatchRef.current); startWatchRef.current = null; }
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
        const textUpToWord = chunkTextContent.substring(0, event.charIndex);
        const wordsBeforeCurrent = textUpToWord.split(/\s+/).filter(w => w.length > 0).length;
        setCurrentWordIndex(chunkWordOffset + wordsBeforeCurrent);
      }
    };

    utterance.onend = () => {
      if (!isStoppedRef.current) {
        speakBrowserChunk(chunkIndex + 1);
      }
    };

    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.error('Speech error:', e.error);
        failSpeech(/unavailable/.test(e.error) || safeVoices().length === 0
          ? NO_VOICE_MESSAGE
          : 'Listening stopped because of a speech problem. Please try again.');
      }
    };

    try {
      synth.speak(utterance);
    } catch {
      failSpeech(NO_VOICE_MESSAGE);
    }
  }, [getVoiceForUtterance, failSpeech]);

  // Progress update loop
  const updateProgress = useCallback(() => {
    if (!isSpeakingRef.current || isPausedRef.current) return;
    
    const fullWordCount = fullWordsRef.current.length;
    const currentIdx = ttsEngine === 'minimax' ? currentAudioChunkRef.current : currentChunkIndexRef.current;
    const chunkOffset = chunkWordOffsetsRef.current[currentIdx] || 0;
    const chunks = ttsEngine === 'minimax' ? audioChunksRef.current : chunksRef.current;
    const currentChunkWords = chunks[currentIdx]?.split(/\s+/).filter(w => w.length > 0).length || 0;
    
    let chunkProgress = 0;
    if (ttsEngine === 'minimax' && audioRef.current) {
      const { currentTime, duration } = audioRef.current;
      chunkProgress = duration > 0 ? currentTime / duration : 0;
    } else {
      const elapsed = Date.now() - chunkStartTimeRef.current;
      const baseWPM = 150;
      const adjustedRate = Math.pow(currentRateRef.current, 0.7);
      const estimatedChunkMs = (currentChunkWords / baseWPM) * 60 * 1000 / adjustedRate;
      chunkProgress = Math.min(elapsed / estimatedChunkMs, 1);
    }
    
    const wordsCompleted = chunkOffset + (currentChunkWords * chunkProgress);
    const overallProgress = fullWordCount > 0 ? (wordsCompleted / fullWordCount) * 100 : 0;
    
    setSmoothProgress(Math.min(overallProgress, 99));
    setEstimatedWordIndex(Math.floor(wordsCompleted));
  }, [ttsEngine]);

  useEffect(() => {
    let intervalId: number | null = null;
    if (isSpeaking && !isPaused) {
      intervalId = window.setInterval(updateProgress, 100);
    }
    return () => { if (intervalId) clearInterval(intervalId); };
  }, [isSpeaking, isPaused, updateProgress]);

  const speak = useCallback((text: string, voiceId?: string, rate: number = 1.0) => {
    // Stop any existing playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    getSynth()?.cancel();
    
    isStoppedRef.current = false;
    languageWarnedRef.current = false;
    fullTextRef.current = text;
    currentVoiceRef.current = voiceId;
    currentRateRef.current = rate;
    
    const fullWords = text.split(/\s+/).filter(w => w.length > 0);
    fullWordsRef.current = fullWords;
    setTotalWords(fullWords.length);
    setCurrentWordIndex(0);
    setEstimatedWordIndex(0);
    setSmoothProgress(0);
    setIsPaused(false);

    if (ttsEngine === 'minimax') {
      // Chunk by character limit for MiniMax
      const charChunks = chunkTextByChars(text);
      audioChunksRef.current = charChunks;
      
      // Also prepare word-level chunks for browser fallback
      const wordChunks = chunkText(text);
      chunksRef.current = wordChunks;
      
      // Calculate word offsets for char chunks
      const offsets: number[] = [];
      let cumulative = 0;
      for (const chunk of charChunks) {
        offsets.push(cumulative);
        cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
      }
      chunkWordOffsetsRef.current = offsets;
      
      playMinimaxChunk(0, charChunks);
    } else {
      const chunks = chunkText(text);
      chunksRef.current = chunks;
      
      const offsets: number[] = [];
      let cumulative = 0;
      for (const chunk of chunks) {
        offsets.push(cumulative);
        cumulative += chunk.split(/\s+/).filter(w => w.length > 0).length;
      }
      chunkWordOffsetsRef.current = offsets;
      
      speakBrowserChunk(0);
    }
  }, [ttsEngine, playMinimaxChunk, speakBrowserChunk]);

  const pause = useCallback(() => {
    if (!isSpeaking || isPaused) return;
    
    if (ttsEngine === 'minimax' && audioRef.current) {
      audioRef.current.pause();
      // Mute to clear the browser tab audio indicator
      audioRef.current.muted = true;
    } else {
      getSynth()?.pause();
    }
    
    setIsPaused(true);
    isPausedRef.current = true;
    pauseStartRef.current = Date.now();
  }, [isSpeaking, isPaused, ttsEngine]);

  const resume = useCallback(() => {
    if (!isPaused) return;
    
    if (ttsEngine === 'minimax' && audioRef.current) {
      audioRef.current.muted = false;
      audioRef.current.play();
    } else {
      getSynth()?.resume();
    }
    
    setIsPaused(false);
    isPausedRef.current = false;
    totalPausedRef.current += Date.now() - pauseStartRef.current;
  }, [isPaused, ttsEngine]);

  const stop = useCallback(() => {
    isStoppedRef.current = true;
    
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    
    if (startWatchRef.current) { clearTimeout(startWatchRef.current); startWatchRef.current = null; }
    getSynth()?.cancel();
    
    // Revoke all blob URLs
    audioBlobUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    audioBlobUrlsRef.current = [];
    
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    setIsPaused(false);
    isPausedRef.current = false;
    setCurrentWordIndex(-1);
    setEstimatedWordIndex(-1);
    setSmoothProgress(0);
    setIsLoading(false);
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
      const currentOffset = chunkWordOffsetsRef.current[
        ttsEngine === 'minimax' ? currentAudioChunkRef.current : currentChunkIndexRef.current
      ] || 0;
      stop();
      setTimeout(() => {
        const remainingText = fullWordsRef.current.slice(currentOffset).join(' ');
        if (remainingText.trim()) {
          currentRateRef.current = newSpeed;
          isStoppedRef.current = false;
          
          if (ttsEngine === 'minimax') {
            const charChunks = chunkTextByChars(remainingText);
            audioChunksRef.current = charChunks;
            const offsets: number[] = [];
            let cum = currentOffset;
            for (const chunk of charChunks) {
              offsets.push(cum);
              cum += chunk.split(/\s+/).filter(w => w.length > 0).length;
            }
            chunkWordOffsetsRef.current = offsets;
            playMinimaxChunk(0, charChunks);
          } else {
            const chunks = chunkText(remainingText);
            chunksRef.current = chunks;
            const offsets: number[] = [];
            let cum = currentOffset;
            for (const chunk of chunks) {
              offsets.push(cum);
              cum += chunk.split(/\s+/).filter(w => w.length > 0).length;
            }
            chunkWordOffsetsRef.current = offsets;
            speakBrowserChunk(0);
          }
        }
      }, 100);
    }
  }, [isSpeaking, speed, stop, ttsEngine, playMinimaxChunk, speakBrowserChunk]);

  const skipForward = useCallback(() => {
    if (!isSpeaking || !fullTextRef.current) return;
    const wordsToSkip = Math.floor((150 / 60) * Math.pow(speed, 0.7) * 10);
    const fullWords = fullWordsRef.current;
    const currentOffset = chunkWordOffsetsRef.current[
      ttsEngine === 'minimax' ? currentAudioChunkRef.current : currentChunkIndexRef.current
    ] || 0;
    const newPos = Math.min(currentOffset + wordsToSkip, fullWords.length - 1);
    const remainingText = fullWords.slice(newPos).join(' ');
    if (!remainingText.trim()) return;
    
    stop();
    setTimeout(() => {
      isStoppedRef.current = false;
      fullTextRef.current = fullWordsRef.current.join(' ');
      
      if (ttsEngine === 'minimax') {
        const charChunks = chunkTextByChars(remainingText);
        audioChunksRef.current = charChunks;
        const offsets: number[] = [];
        let cum = newPos;
        for (const chunk of charChunks) { offsets.push(cum); cum += chunk.split(/\s+/).filter(w => w.length > 0).length; }
        chunkWordOffsetsRef.current = offsets;
        setEstimatedWordIndex(newPos);
        setSmoothProgress((newPos / fullWords.length) * 100);
        playMinimaxChunk(0, charChunks);
      } else {
        const chunks = chunkText(remainingText);
        chunksRef.current = chunks;
        const offsets: number[] = [];
        let cum = newPos;
        for (const chunk of chunks) { offsets.push(cum); cum += chunk.split(/\s+/).filter(w => w.length > 0).length; }
        chunkWordOffsetsRef.current = offsets;
        setEstimatedWordIndex(newPos);
        setSmoothProgress((newPos / fullWords.length) * 100);
        speakBrowserChunk(0);
      }
    }, 50);
  }, [isSpeaking, speed, stop, ttsEngine, playMinimaxChunk, speakBrowserChunk]);

  const skipBackward = useCallback(() => {
    if (!isSpeaking || !fullTextRef.current) return;
    const wordsToSkip = Math.floor((150 / 60) * Math.pow(speed, 0.7) * 10);
    const fullWords = fullWordsRef.current;
    const currentOffset = chunkWordOffsetsRef.current[
      ttsEngine === 'minimax' ? currentAudioChunkRef.current : currentChunkIndexRef.current
    ] || 0;
    const newPos = Math.max(currentOffset - wordsToSkip, 0);
    const remainingText = fullWords.slice(newPos).join(' ');
    if (!remainingText.trim()) return;
    
    stop();
    setTimeout(() => {
      isStoppedRef.current = false;
      fullTextRef.current = fullWordsRef.current.join(' ');
      
      if (ttsEngine === 'minimax') {
        const charChunks = chunkTextByChars(remainingText);
        audioChunksRef.current = charChunks;
        const offsets: number[] = [];
        let cum = newPos;
        for (const chunk of charChunks) { offsets.push(cum); cum += chunk.split(/\s+/).filter(w => w.length > 0).length; }
        chunkWordOffsetsRef.current = offsets;
        setEstimatedWordIndex(newPos);
        setSmoothProgress((newPos / fullWords.length) * 100);
        playMinimaxChunk(0, charChunks);
      } else {
        const chunks = chunkText(remainingText);
        chunksRef.current = chunks;
        const offsets: number[] = [];
        let cum = newPos;
        for (const chunk of chunks) { offsets.push(cum); cum += chunk.split(/\s+/).filter(w => w.length > 0).length; }
        chunkWordOffsetsRef.current = offsets;
        setEstimatedWordIndex(newPos);
        setSmoothProgress((newPos / fullWords.length) * 100);
        speakBrowserChunk(0);
      }
    }, 50);
  }, [isSpeaking, speed, stop, ttsEngine, playMinimaxChunk, speakBrowserChunk]);

  const speakFromPosition = useCallback((fullText: string, selectedText: string, voiceId?: string, rate: number = 1.0, charOffset?: number) => {
    const searchText = selectedText.trim();
    
    // Use the provided character offset if available, otherwise fall back to indexOf
    let textIndex: number;
    if (charOffset !== undefined && charOffset >= 0 && charOffset < fullText.length) {
      textIndex = charOffset;
    } else {
      textIndex = fullText.indexOf(searchText);
    }
    
    if (textIndex === -1) {
      speak(fullText, voiceId, rate);
      return;
    }
    
    const textBefore = fullText.substring(0, textIndex);
    const wordsBefore = textBefore.split(/\s+/).filter(w => w.length > 0).length;
    const fullWords = fullText.split(/\s+/).filter(w => w.length > 0);
    const remainingText = fullWords.slice(wordsBefore).join(' ');
    
    if (!remainingText.trim()) {
      speak(fullText, voiceId, rate);
      return;
    }
    
    // Stop existing
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    getSynth()?.cancel();
    
    isStoppedRef.current = false;
    languageWarnedRef.current = false;
    fullTextRef.current = fullText;
    currentVoiceRef.current = voiceId;
    currentRateRef.current = rate;
    fullWordsRef.current = fullWords;
    setTotalWords(fullWords.length);
    setCurrentWordIndex(wordsBefore);
    setEstimatedWordIndex(wordsBefore);
    setSmoothProgress((wordsBefore / fullWords.length) * 100);
    setIsPaused(false);

    if (ttsEngine === 'minimax') {
      const charChunks = chunkTextByChars(remainingText);
      audioChunksRef.current = charChunks;
      const offsets: number[] = [];
      let cum = wordsBefore;
      for (const chunk of charChunks) { offsets.push(cum); cum += chunk.split(/\s+/).filter(w => w.length > 0).length; }
      chunkWordOffsetsRef.current = offsets;
      playMinimaxChunk(0, charChunks);
    } else {
      const chunks = chunkText(remainingText);
      chunksRef.current = chunks;
      const offsets: number[] = [];
      let cum = wordsBefore;
      for (const chunk of chunks) { offsets.push(cum); cum += chunk.split(/\s+/).filter(w => w.length > 0).length; }
      chunkWordOffsetsRef.current = offsets;
      speakBrowserChunk(0);
    }
  }, [speak, ttsEngine, playMinimaxChunk, speakBrowserChunk]);

  return { 
    isSpeaking, 
    isPaused,
    currentWordIndex,
    estimatedWordIndex,
    voices, 
    bestVoice: bestVoiceRef.current,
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
    // New MiniMax-specific
    ttsEngine,
    setTtsEngine,
    minimaxVoice,
    setMinimaxVoice,
    isLoading,
    minimaxVoices: MINIMAX_VOICES,
  };
}
