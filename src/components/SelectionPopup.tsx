import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { SelectionPopupData, SUPPORTED_LANGUAGES } from '@/types/reading';
import { 
  Languages, 
  BookOpen, 
  Sparkles, 
  Loader2,
  X,
  ChevronDown,
  Highlighter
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
}

export function SelectionPopup({ 
  data, 
  onClose, 
  lastTranslateLang,
  onLanguageChange,
  isHighlighted = false,
  onToggleHighlight,
}: SelectionPopupProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);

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

  return (
    <div
      className="fixed z-50 selection-popup"
      style={{
        left: Math.min(Math.max(data.x - 200, 10), window.innerWidth - 420),
        top: Math.min(data.y + 10, window.innerHeight - 500),
      }}
    >
      <div className="w-[400px] bg-card rounded-xl border border-border shadow-2xl overflow-hidden">
        {/* Selected Text Preview */}
        <div className="p-5 border-b border-border bg-muted/30">
          <div className="flex items-start justify-between gap-3">
            <p className="text-base leading-relaxed line-clamp-4">
              "{data.text}"
            </p>
            <button
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-muted transition-colors shrink-0"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="p-5 space-y-4">
          {/* Translate with language selector */}
          <div className="flex gap-3">
            <Select value={lastTranslateLang} onValueChange={onLanguageChange}>
              <SelectTrigger className="flex-1 h-11 text-base">
                <Languages className="w-5 h-5 mr-2" />
                <SelectValue placeholder="Translate to..." />
                <ChevronDown className="w-5 h-5 ml-auto" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGUAGES.filter(l => l.code !== 'en').map((lang) => (
                  <SelectItem key={lang.code} value={lang.code} className="text-base">
                    {lang.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button 
              onClick={handleTranslate} 
              disabled={isLoading}
              className="shrink-0 h-11 px-5 text-base"
            >
              {isLoading && activeAction === 'translate' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                'Translate'
              )}
            </Button>
          </div>

          {/* Highlight, Define, Simplify buttons */}
          <div className="flex gap-3">
            {onToggleHighlight && (
              <Button
                variant={isHighlighted ? "default" : "outline"}
                onClick={handleToggleHighlight}
                className={cn("flex-1 h-11 text-base", isHighlighted && "bg-yellow-500 hover:bg-yellow-600")}
              >
                <Highlighter className="w-5 h-5 mr-2" />
                {isHighlighted ? 'Unhighlight' : 'Highlight'}
              </Button>
            )}
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={handleDefine}
              disabled={isLoading}
              className="flex-1 h-11 text-base"
            >
              {isLoading && activeAction === 'define' ? (
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
              ) : (
                <BookOpen className="w-5 h-5 mr-2" />
              )}
              Define
            </Button>
            <Button
              variant="outline"
              onClick={handleSimplify}
              disabled={isLoading}
              className="flex-1 h-11 text-base"
            >
              {isLoading && activeAction === 'simplify' ? (
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
              ) : (
                <Sparkles className="w-5 h-5 mr-2" />
              )}
              Simplify
            </Button>
          </div>

          {/* Result */}
          {result && (
            <div className="p-4 bg-muted/50 rounded-lg border border-border max-h-60 overflow-y-auto">
              <p 
                className="text-lg leading-relaxed whitespace-pre-wrap"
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
