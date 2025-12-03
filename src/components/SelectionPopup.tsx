import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SelectionPopupData, SUPPORTED_LANGUAGES } from '@/types/reading';
import { 
  Languages, 
  BookOpen, 
  Sparkles, 
  Loader2,
  X,
  ChevronDown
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

interface SelectionPopupProps {
  data: SelectionPopupData;
  onClose: () => void;
}

export function SelectionPopup({ data, onClose }: SelectionPopupProps) {
  const [targetLang, setTargetLang] = useState('es');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);

  const handleTranslate = async () => {
    setIsLoading(true);
    setActiveAction('translate');
    try {
      const { data: responseData, error } = await supabase.functions.invoke('translate', {
        body: { text: data.text, targetLang }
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

  const reset = () => {
    setResult(null);
    setActiveAction(null);
  };

  return (
    <div
      className="fixed z-50 selection-popup"
      style={{
        left: Math.min(Math.max(data.x - 160, 10), window.innerWidth - 340),
        top: Math.min(data.y + 10, window.innerHeight - 350),
      }}
    >
      <div className="w-80 bg-card rounded-xl border border-border shadow-2xl overflow-hidden">
        {/* Selected Text Preview */}
        <div className="p-4 border-b border-border bg-muted/30">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-reading leading-relaxed line-clamp-3">
              "{data.text}"
            </p>
            <button
              onClick={onClose}
              className="p-1 rounded-md hover:bg-muted transition-colors shrink-0"
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 space-y-3">
          {/* Translate with language selector */}
          <div className="flex gap-2">
            <Select value={targetLang} onValueChange={setTargetLang}>
              <SelectTrigger className="flex-1">
                <Languages className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Translate to..." />
                <ChevronDown className="w-4 h-4 ml-auto" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGUAGES.filter(l => l.code !== 'en').map((lang) => (
                  <SelectItem key={lang.code} value={lang.code}>
                    {lang.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button 
              onClick={handleTranslate} 
              disabled={isLoading}
              size="sm"
              className="shrink-0"
            >
              {isLoading && activeAction === 'translate' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                'Go'
              )}
            </Button>
          </div>

          {/* Define & Simplify buttons */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDefine}
              disabled={isLoading}
              className="flex-1"
            >
              {isLoading && activeAction === 'define' ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <BookOpen className="w-4 h-4 mr-2" />
              )}
              Define
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSimplify}
              disabled={isLoading}
              className="flex-1"
            >
              {isLoading && activeAction === 'simplify' ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <Sparkles className="w-4 h-4 mr-2" />
              )}
              Simplify
            </Button>
          </div>

          {/* Result */}
          {result && (
            <div className="mt-3 p-3 bg-muted/50 rounded-lg border border-border">
              <p className="text-sm font-reading leading-relaxed whitespace-pre-wrap">{result}</p>
              <button
                onClick={reset}
                className="mt-2 text-xs text-primary hover:underline"
              >
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
