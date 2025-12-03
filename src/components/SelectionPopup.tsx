import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SelectionPopupData, SUPPORTED_LANGUAGES } from '@/types/reading';
import { 
  Languages, 
  BookOpen, 
  Sparkles, 
  Loader2,
  X,
  ChevronDown,
  MessageSquarePlus,
  Mic,
  MicOff,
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

// Type for Web Speech API
interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

interface SelectionPopupProps {
  data: SelectionPopupData;
  onClose: () => void;
  lastTranslateLang: string;
  onLanguageChange: (lang: string) => void;
  onAddAnnotation?: (note: string, highlightedText: string) => void;
  isHighlighted?: boolean;
  onToggleHighlight?: (text: string) => void;
}

export function SelectionPopup({ 
  data, 
  onClose, 
  lastTranslateLang,
  onLanguageChange,
  onAddAnnotation,
  isHighlighted = false,
  onToggleHighlight,
}: SelectionPopupProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const startVoiceInput = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      toast.error('Voice input is not supported in your browser');
      return;
    }

    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition: SpeechRecognitionInstance = new SpeechRecognitionAPI();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsRecording(true);
    };

    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results)
        .map((result: any) => result[0].transcript)
        .join('');
      setNoteText(transcript);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsRecording(false);
      if (event.error !== 'no-speech') {
        toast.error('Voice input error. Please try again.');
      }
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopVoiceInput = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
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

  const handleSaveNote = () => {
    if (noteText.trim() && onAddAnnotation) {
      onAddAnnotation(noteText.trim(), data.text);
      setNoteText('');
      setShowNoteInput(false);
      toast.success('Note saved');
    }
  };

  return (
    <div
      className="fixed z-50 selection-popup"
      style={{
        left: Math.min(Math.max(data.x - 160, 10), window.innerWidth - 340),
        top: Math.min(data.y + 10, window.innerHeight - 400),
      }}
    >
      <div className="w-80 bg-card rounded-xl border border-border shadow-2xl overflow-hidden">
        {/* Selected Text Preview */}
        <div className="p-4 border-b border-border bg-muted/30">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm leading-relaxed line-clamp-3">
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
            <Select value={lastTranslateLang} onValueChange={onLanguageChange}>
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
                'Translate'
              )}
            </Button>
          </div>

          {/* Highlight, Define, Simplify buttons */}
          <div className="flex gap-2">
            {onToggleHighlight && (
              <Button
                variant={isHighlighted ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  onToggleHighlight(data.text);
                  toast.success(isHighlighted ? 'Highlight removed' : 'Text highlighted');
                }}
                className={cn("flex-1", isHighlighted && "bg-yellow-500 hover:bg-yellow-600")}
              >
                <Highlighter className="w-4 h-4 mr-2" />
                {isHighlighted ? 'Unhighlight' : 'Highlight'}
              </Button>
            )}
          </div>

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

          {/* Add Note button */}
          {onAddAnnotation && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowNoteInput(!showNoteInput)}
              className="w-full"
            >
              <MessageSquarePlus className="w-4 h-4 mr-2" />
              {showNoteInput ? 'Cancel Note' : 'Add Note'}
            </Button>
          )}

          {/* Note input with voice */}
          {showNoteInput && (
            <div className="space-y-2">
              <div className="relative">
                <Textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add your note about this text..."
                  className="text-xs h-20 resize-none pr-10"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={isRecording ? stopVoiceInput : startVoiceInput}
                  className={`absolute right-2 top-2 p-1.5 rounded-md transition-colors ${
                    isRecording 
                      ? 'bg-red-500 text-white animate-pulse' 
                      : 'bg-muted hover:bg-muted/80'
                  }`}
                  title={isRecording ? 'Stop recording' : 'Start voice input'}
                >
                  {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
              <Button size="sm" className="w-full" onClick={handleSaveNote} disabled={!noteText.trim()}>
                Save Note
              </Button>
            </div>
          )}

          {/* Result */}
          {result && (
            <div className="p-3 bg-muted/50 rounded-lg border border-border max-h-40 overflow-y-auto">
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
