import { useState } from 'react';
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
  BookPlus
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  const [originalText, setOriginalText] = useState<string | null>(null);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [hoveredSentence, setHoveredSentence] = useState<number | null>(null);

  // Split text into sentences for side-by-side view
  const splitIntoSentences = (text: string): string[] => {
    return text.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0);
  };

  const handleTranslate = async () => {
    setIsLoading(true);
    setActiveAction('translate');
    try {
      const { data: responseData, error } = await supabase.functions.invoke('translate', {
        body: { text: data.text, targetLang: lastTranslateLang }
      });
      
      if (error) throw error;
      setOriginalText(data.text);
      setTranslatedText(responseData.result);
      setResult(null); // Clear single result view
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
    setOriginalText(null);
    setTranslatedText(null);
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
    setOriginalText(null);
    setTranslatedText(null);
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

  const originalSentences = originalText ? splitIntoSentences(originalText) : [];
  const translatedSentences = translatedText ? splitIntoSentences(translatedText) : [];

  return (
    <div
      className="fixed z-50 selection-popup"
      style={{
        left: Math.min(Math.max(data.x - 280, 10), window.innerWidth - 580),
        top: Math.min(data.y + 10, window.innerHeight - 550),
      }}
    >
      <div className="w-[560px] bg-card rounded-xl border border-border shadow-2xl overflow-hidden">
        {/* Selected Text Preview */}
        <div className="p-4 border-b border-border bg-muted/30">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm leading-relaxed line-clamp-3 text-muted-foreground">
              "{data.text}"
            </p>
            <button
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-muted transition-colors shrink-0"
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 space-y-3">
          {/* Translate with language selector */}
          <div className="flex gap-2">
            <Select value={lastTranslateLang} onValueChange={onLanguageChange}>
              <SelectTrigger className="flex-1 h-9 text-sm">
                <Languages className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Translate to..." />
                <ChevronDown className="w-4 h-4 ml-auto" />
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
              className="shrink-0 h-9 px-4 text-sm"
            >
              {isLoading && activeAction === 'translate' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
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
              className="flex-1 h-9 text-sm"
            >
              {isLoading && activeAction === 'define' ? (
                <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
              ) : (
                <BookOpen className="w-4 h-4 mr-1.5" />
              )}
              Define
            </Button>
            <Button
              variant="outline"
              onClick={handleSimplify}
              disabled={isLoading}
              className="flex-1 h-9 text-sm"
            >
              {isLoading && activeAction === 'simplify' ? (
                <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
              ) : (
                <Sparkles className="w-4 h-4 mr-1.5" />
              )}
              Simplify
            </Button>
            {onToggleHighlight && (
              <Button
                variant={isHighlighted ? "default" : "outline"}
                onClick={handleToggleHighlight}
                className={cn("h-9 text-sm px-3", isHighlighted && "bg-yellow-500 hover:bg-yellow-600")}
              >
                <Highlighter className="w-4 h-4" />
              </Button>
            )}
            {onAddToDictionary && (
              <Button
                variant="outline"
                onClick={handleAddToDictionary}
                disabled={isLoading && activeAction === 'dictionary'}
                className="h-9 text-sm px-3"
                title="Add to Dictionary"
              >
                {isLoading && activeAction === 'dictionary' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BookPlus className="w-4 h-4" />
                )}
              </Button>
            )}
          </div>

          {/* Side-by-side Translation View */}
          {originalText && translatedText && (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="grid grid-cols-2 text-xs font-medium text-muted-foreground bg-muted/50 border-b border-border">
                <div className="px-3 py-2">Original</div>
                <div className="px-3 py-2 border-l border-border">Translation</div>
              </div>
              <div className="max-h-56 overflow-y-auto">
                {originalSentences.map((sentence, idx) => (
                  <div 
                    key={idx}
                    className={cn(
                      "grid grid-cols-2 border-b border-border/50 last:border-0 transition-colors",
                      hoveredSentence === idx && "bg-primary/10"
                    )}
                    onMouseEnter={() => setHoveredSentence(idx)}
                    onMouseLeave={() => setHoveredSentence(null)}
                  >
                    <div className="px-3 py-2 text-sm leading-relaxed">
                      {sentence}
                    </div>
                    <div className="px-3 py-2 text-sm leading-relaxed border-l border-border/50">
                      {translatedSentences[idx] || '...'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Single Result View */}
          {result && !translatedText && (
            <div className="p-3 bg-muted/50 rounded-lg border border-border max-h-56 overflow-y-auto">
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
