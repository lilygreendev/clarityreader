import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { SelectionPopupData, SUPPORTED_LANGUAGES } from '@/types/reading';
import { 
  Languages, 
  BookOpen, 
  Sparkles, 
  Loader2,
  X,
  ChevronDown,
  Highlighter,
  BookPlus,
  Copy,
  Check,
  Volume2,
  Square
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface SelectionPopupProps {
  data: SelectionPopupData;
  onClose: () => void;
  lastTranslateLang: string;
  onLanguageChange: (lang: string) => void;
  isHighlighted?: boolean;
  onToggleHighlight?: (text: string) => boolean;
  onAddToDictionary?: (word: string, definition: string) => void;
}

export function SelectionPopup({ 
  data, 
  onClose, 
  lastTranslateLang,
  onLanguageChange,
  isHighlighted = false,
  onToggleHighlight,
  onAddToDictionary,
}: SelectionPopupProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Stop speech when popup closes
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleSpeak = () => {
    if (!('speechSynthesis' in window)) {
      toast.error('Text-to-speech not supported');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(data.text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    // Try to get a good English voice
    const voices = window.speechSynthesis.getVoices();
    const englishVoice = voices.find(v => v.lang.startsWith('en'));
    if (englishVoice) {
      utterance.voice = englishVoice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(data.text);
      setCopied(true);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error('Failed to copy text');
    }
  };

  const handleTranslate = async () => {
    setIsLoading(true);
    setActiveAction('translate');
    try {
      const { data: responseData, error } = await supabase.functions.invoke('translate', {
        body: { text: data.text, targetLang: lastTranslateLang }
      });
      
      if (error) throw error;
      setResult(responseData.result);
    } catch (error: any) {
      console.error('Translation error:', error);
      toast.error('Translation failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDefine = async () => {
    setIsLoading(true);
    setActiveAction('define');
    try {
      const { data: responseData, error } = await supabase.functions.invoke('ai-text', {
        body: { text: data.text, action: 'define' }
      });
      
      if (error) throw error;
      setResult(responseData.result);
    } catch (error: any) {
      console.error('Definition error:', error);
      toast.error('Could not get definition. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSimplify = async () => {
    setIsLoading(true);
    setActiveAction('simplify');
    try {
      const { data: responseData, error } = await supabase.functions.invoke('ai-text', {
        body: { text: data.text, action: 'simplify' }
      });
      
      if (error) throw error;
      setResult(responseData.result);
    } catch (error: any) {
      console.error('Simplify error:', error);
      toast.error('Could not simplify text. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleHighlight = () => {
    if (onToggleHighlight) {
      const wasAdded = onToggleHighlight(data.text);
      toast.success(wasAdded ? 'Text highlighted' : 'Highlight removed');
    }
  };

  const handleAddToDictionary = async () => {
    if (!onAddToDictionary) return;
    
    // If we already have a definition, use it
    if (result && activeAction === 'define') {
      const wordMatch = result.match(/\*\*Word\*\*:\s*(.+?)(?:\n|$)/);
      const correctWord = wordMatch ? wordMatch[1].trim() : data.text.trim();
      onAddToDictionary(correctWord, result);
      toast.success('Added to dictionary!');
      return;
    }
    
    // Otherwise, look up the word first
    setIsLoading(true);
    setActiveAction('dictionary');
    try {
      const { data: responseData, error } = await supabase.functions.invoke('ai-text', {
        body: { text: data.text, action: 'define' }
      });
      
      if (error) throw error;
      
      const wordMatch = responseData.result.match(/\*\*Word\*\*:\s*(.+?)(?:\n|$)/);
      const correctWord = wordMatch ? wordMatch[1].trim() : data.text.trim();
      onAddToDictionary(correctWord, responseData.result);
      toast.success('Added to dictionary!');
    } catch (error: any) {
      console.error('Dictionary error:', error);
      toast.error('Could not add to dictionary. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const popupWidth = isMobile ? Math.min(window.innerWidth - 20, 340) : 340;

  return (
    <div
      className="fixed z-50 selection-popup"
      style={{
        left: Math.min(Math.max(data.x - popupWidth / 2, 10), window.innerWidth - popupWidth - 10),
        top: Math.min(data.y + 10, window.innerHeight - 400),
      }}
    >
      <div 
        className="bg-card rounded-xl border border-border shadow-2xl overflow-hidden"
        style={{ width: popupWidth }}
      >
        {/* Selected Text Preview */}
        <div className="p-3 sm:p-4 border-b border-border bg-muted/30">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm leading-relaxed line-clamp-2 text-muted-foreground flex-1">
              "{data.text}"
            </p>
            <div className="flex items-center gap-1 shrink-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleCopy}
                    className="p-1 rounded-md hover:bg-muted transition-colors"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-green-500" />
                    ) : (
                      <Copy className="w-4 h-4 text-muted-foreground" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{copied ? 'Copied!' : 'Copy to clipboard'}</p>
                </TooltipContent>
              </Tooltip>
              <button
                onClick={onClose}
                className="p-1 rounded-md hover:bg-muted transition-colors"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-3 sm:p-4 space-y-2 sm:space-y-3">
          {/* Translate with language selector */}
          <div className="flex gap-1.5 sm:gap-2">
            <Select value={lastTranslateLang} onValueChange={onLanguageChange}>
              <SelectTrigger className="flex-1 h-8 sm:h-9 text-xs sm:text-sm">
                <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />
                <SelectValue placeholder="Translate to..." />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGUAGES.filter(l => l.code !== 'en').map((lang) => (
                  <SelectItem key={lang.code} value={lang.code} className="text-sm">
                    {lang.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button 
              onClick={handleTranslate} 
              disabled={isLoading}
              className="shrink-0 h-8 sm:h-9 px-3 text-xs sm:text-sm"
            >
              {isLoading && activeAction === 'translate' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                'Translate'
              )}
            </Button>
          </div>

          {/* Action buttons row */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleDefine}
              disabled={isLoading}
              className="flex-1 h-10 sm:h-11 text-sm gap-2"
            >
              {isLoading && activeAction === 'define' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <>
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Define</span>
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={handleSimplify}
              disabled={isLoading}
              className="flex-1 h-10 sm:h-11 text-sm gap-2"
            >
              {isLoading && activeAction === 'simplify' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <>
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Simplify</span>
                </>
              )}
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={isSpeaking ? "default" : "outline"}
                  onClick={handleSpeak}
                  className={cn("h-10 sm:h-11 w-14 px-0", isSpeaking && "bg-primary")}
                >
                  {isSpeaking ? (
                    <Square className="w-5 h-5 shrink-0" />
                  ) : (
                    <Volume2 className="w-5 h-5 shrink-0" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{isSpeaking ? 'Stop' : 'Listen'}</p>
              </TooltipContent>
            </Tooltip>
            {onToggleHighlight && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={isHighlighted ? "default" : "outline"}
                    onClick={handleToggleHighlight}
                    className={cn("h-10 sm:h-11 w-14 px-0", isHighlighted && "bg-yellow-500 hover:bg-yellow-600")}
                  >
                    <Highlighter className="w-5 h-5 shrink-0" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{isHighlighted ? 'Remove Highlight' : 'Highlight'}</p>
                </TooltipContent>
              </Tooltip>
            )}
            {onAddToDictionary && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={handleAddToDictionary}
                    disabled={isLoading && activeAction === 'dictionary'}
                    className="h-10 sm:h-11 w-14 px-0"
                  >
                    {isLoading && activeAction === 'dictionary' ? (
                      <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    ) : (
                      <BookPlus className="w-5 h-5 shrink-0" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Add to Dictionary</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Result View */}
          {result && (
            <div className="p-2 sm:p-3 bg-muted/50 rounded-lg border border-border max-h-48 sm:max-h-56 overflow-y-auto">
              <p 
                className="text-sm leading-relaxed whitespace-pre-wrap"
                dangerouslySetInnerHTML={{ 
                  __html: result
                    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                    .replace(/\n/g, '<br />')
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
