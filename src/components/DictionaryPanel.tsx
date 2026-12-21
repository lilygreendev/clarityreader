import { invokeAiText } from '@/lib/requireAuth';
import { lookupDefinition } from '@/lib/freeLookup';
import { useState, memo } from 'react';
import { SavedWord } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Book, Trash2, Search, Plus, ChevronDown, ChevronRight, GraduationCap } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { sanitizeHtml } from '@/utils/textProcessor';

interface DictionaryPanelProps {
  savedWords: SavedWord[];
  onAddWord: (word: string, definition: string) => void;
  onRemoveWord: (id: string) => void;
  onOpenFlashcards: () => void;
}

// Parse markdown bold (**text**) to HTML with line breaks before bold
function parseMarkdown(text: string): string {
  const html = text
    .replace(/\*\*([^*]+)\*\*:/g, '<br /><strong>$1</strong>:')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/^\s*<br \/>/, ''); // Remove leading break
  return sanitizeHtml(html);
}

// Word item with expandable definition
const WordItem = memo(function WordItem({ 
  item, 
  onRemove 
}: { 
  item: SavedWord; 
  onRemove: () => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="bg-muted/50 rounded-lg overflow-hidden">
      <div className="flex items-center">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          className="flex-1 min-w-0 p-2.5 flex items-center gap-2 hover:bg-muted/70 transition-colors text-left"
        >
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          )}
          <span className="font-medium text-sm break-words min-w-0">{item.word}</span>
        </button>
        <button
          onClick={onRemove}
          aria-label={`Remove ${item.word}`}
          title="Remove word"
          className="shrink-0 h-8 w-8 mr-1 inline-flex items-center justify-center rounded hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Trash2 className="w-3.5 h-3.5 text-destructive" />
        </button>
      </div>
      
      {isExpanded && (
        <div className="px-3 pb-3 pt-1 border-t border-border/50">
          <p 
            className="text-xs text-muted-foreground leading-relaxed"
            dangerouslySetInnerHTML={{ __html: parseMarkdown(item.definition) }}
          />
        </div>
      )}
    </div>
  );
});

export const DictionaryPanel = memo(function DictionaryPanel({ 
  savedWords, 
  onAddWord, 
  onRemoveWord,
  onOpenFlashcards 
}: DictionaryPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [newWord, setNewWord] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);

  const filteredWords = savedWords.filter(w => 
    w.word.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleLookup = async () => {
    if (!newWord.trim()) return;
    
    setIsLookingUp(true);
    try {
      let result = await lookupDefinition(newWord).catch(() => null);
      if (!result) {
        const { data: s } = await supabase.auth.getSession();
        if (!s.session) {
          toast.error('No dictionary entry found. Sign in to use AI for phrases.');
          return;
        }
        result = await invokeAiText(newWord.trim(), 'define', 'AI dictionary lookup');
      }
      if (result === null) return;
      const wordMatch = result.match(/\*\*Word(?:\/Phrase)?\*\*:\s*(.+?)(?:\n|$)/);
      const correctWord = wordMatch ? wordMatch[1].trim() : newWord.trim();
      
      onAddWord(correctWord, result);
      setNewWord('');
      toast.success('Word added to dictionary');
    } catch (err) {
      toast.error('Failed to look up word');
    } finally {
      setIsLookingUp(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Book className="w-4 h-4 text-primary-strong" />
          <h2 className="text-base font-semibold">Dictionary</h2>
        </div>
        {savedWords.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            id="open-flashcards"
            onClick={onOpenFlashcards}
            className="h-7 text-xs"
          >
            <GraduationCap className="w-3.5 h-3.5 mr-1" />
            Flashcards
          </Button>
        )}
      </div>

      {/* Add new word */}
      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">Look up a word</label>
        <div className="flex gap-1.5">
          <Input
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Enter word..."
            aria-label="Look up a word"
            className="h-8 text-sm"
            onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
          />
          <Button 
            size="sm" 
            onClick={handleLookup}
            disabled={isLookingUp || !newWord.trim()}
            aria-label="Look up word"
            className="h-8 px-2"
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Search saved words */}
      {savedWords.length > 0 && (
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Search saved words</label>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search..."
              aria-label="Search saved words"
              className="h-8 text-sm pl-7"
            />
          </div>
        </div>
      )}

      {/* Word list */}
      <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
        {filteredWords.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            {savedWords.length === 0 ? 'No saved words yet' : 'No matching words'}
          </p>
        ) : (
          filteredWords.map((item) => (
            <WordItem 
              key={item.id} 
              item={item} 
              onRemove={() => onRemoveWord(item.id)} 
            />
          ))
        )}
      </div>

      {/* Stats */}
      {savedWords.length > 0 && (
        <div className="pt-2 border-t border-border">
          <p className="text-xs text-muted-foreground text-center">
            {savedWords.length} word{savedWords.length !== 1 ? 's' : ''} saved
          </p>
        </div>
      )}
    </div>
  );
});
