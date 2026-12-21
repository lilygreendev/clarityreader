import { requireAuth, invokeAiText } from '@/lib/requireAuth';
import { translateText, translationProblemText, lookupDefinition } from '@/lib/freeLookup';
import { useState, useEffect } from 'react';
import { sanitizeHtml } from '@/utils/textProcessor';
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
  onSpeakFromSelection?: (selectedText: string, charOffset?: number) => void;
  isSpeakingDocument?: boolean;
  onStopSpeaking?: () => void;
}

export function SelectionPopup({ 
  data, 
  onClose, 
  lastTranslateLang,
  onLanguageChange,
  isHighlighted = false,
  onToggleHighlight,
  onAddToDictionary,
  onSpeakFromSelection,
  isSpeakingDocument = false,
  onStopSpeaking,
}: SelectionPopupProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Escape closes the tools first; an open menu (the language list) keeps its own Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="listbox"],[role="dialog"]')) return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const handleSpeak = () => {
    if (isSpeakingDocument && onStopSpeaking) {
      onStopSpeaking();
      return;
    }

    if (onSpeakFromSelection) {
      onSpeakFromSelection(data.text, data.charOffset);
    }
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
      setResult(await translateText(data.text, lastTranslateLang));
    } catch (error: any) {
      setActiveAction(null);
      toast.error(translationProblemText(error), {
        id: 'translate-selection',
        duration: 15000,
        action: { label: 'Try again', onClick: () => { void handleTranslate(); } },
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Free dictionary first; AI only for phrases/unknown words when signed in.
  const getDefinition = async (feature: string): Promise<string | null> => {
    const free = await lookupDefinition(data.text).catch(() => null);
    if (free) return free;
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) {
      toast.error('No dictionary entry found. Sign in to use AI for phrases.');
      return null;
    }
    return invokeAiText(data.text, 'define', feature);
  };

  const handleDefine = async () => {
    setIsLoading(true);
    setActiveAction('define');
    try {
      const r = await getDefinition('AI definitions');
      if (r !== null) setResult(r);
    } catch (error: any) {
      console.error('Definition error:', error);
      toast.error('Could not get definition. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSimplify = async () => {
    if (!(await requireAuth('AI simplification'))) return;
    setIsLoading(true);
    setActiveAction('simplify');
    try {
      const r = await invokeAiText(data.text, 'simplify', 'AI simplification');
      if (r !== null) setResult(r);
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
    
    setIsLoading(true);
    setActiveAction('dictionary');
    try {
      const r = await getDefinition('AI dictionary lookup');
      if (r === null) return;
      const wordMatch = r.match(/\*\*Word\*\*:\s*(.+?)(?:\n|$)/);
      const correctWord = wordMatch ? wordMatch[1].trim() : data.text.trim();
      onAddToDictionary(correctWord, r);
      toast.success('Added to dictionary!');
    } catch (error: any) {
      console.error('Dictionary error:', error);
      toast.error('Could not add to dictionary. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const popupWidth = isMobile ? Math.min(window.innerWidth - 20, 420) : 420;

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
                    aria-label="Copy to clipboard" onClick={handleCopy}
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
                aria-label="Close selection tools" onClick={onClose}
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
              <SelectTrigger aria-label="Selection translation language" className="flex-1 h-11 sm:h-11 text-xs sm:text-sm">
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
              className="shrink-0 h-11 sm:h-11 px-3 text-xs sm:text-sm"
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
              className="flex-1 h-11 sm:h-11 text-sm gap-2"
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
              className="flex-1 h-11 sm:h-11 text-sm gap-2"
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
                  variant={isSpeakingDocument ? "default" : "outline"}
                  aria-label={isSpeakingDocument ? "Stop reading" : "Read from here"} onClick={handleSpeak}
                  className={cn("h-11 sm:h-11 w-14 px-0", isSpeakingDocument && "bg-primary")}
                >
                  {isSpeakingDocument ? (
                    <Square className="w-5 h-5 shrink-0" />
                  ) : (
                    <Volume2 className="w-5 h-5 shrink-0" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{isSpeakingDocument ? 'Stop' : 'Read from here'}</p>
              </TooltipContent>
            </Tooltip>
            {onToggleHighlight && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={isHighlighted ? "default" : "outline"}
                    aria-label={isHighlighted ? "Remove highlight" : "Highlight"} onClick={handleToggleHighlight}
                    className={cn("h-11 sm:h-11 w-14 px-0", isHighlighted && "bg-yellow-500 hover:bg-yellow-600")}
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
                    aria-label="Add to dictionary" onClick={handleAddToDictionary}
                    disabled={isLoading && activeAction === 'dictionary'}
                    className="h-11 sm:h-11 w-14 px-0"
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
                  __html: sanitizeHtml(
                    result
                      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                      .replace(/\n/g, '<br />')
                  )
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
