import { useState } from 'react';
import { SavedWord } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Book, Trash2, Search, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface DictionaryPanelProps {
  savedWords: SavedWord[];
  onAddWord: (word: string, definition: string) => void;
  onRemoveWord: (id: string) => void;
}

export function DictionaryPanel({ savedWords, onAddWord, onRemoveWord }: DictionaryPanelProps) {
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
      const { data, error } = await supabase.functions.invoke('ai-text', {
        body: { text: newWord.trim(), action: 'define' }
      });

      if (error) throw error;
      
      onAddWord(newWord.trim(), data.result);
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
      <div className="flex items-center gap-2">
        <Book className="w-4 h-4 text-primary" />
        <h2 className="text-base font-semibold">Dictionary</h2>
      </div>

      {/* Add new word */}
      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">Look up a word</label>
        <div className="flex gap-1.5">
          <Input
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Enter word..."
            className="h-8 text-sm"
            onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
          />
          <Button 
            size="sm" 
            onClick={handleLookup}
            disabled={isLookingUp || !newWord.trim()}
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
              className="h-8 text-sm pl-7"
            />
          </div>
        </div>
      )}

      {/* Word list */}
      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
        {filteredWords.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            {savedWords.length === 0 ? 'No saved words yet' : 'No matching words'}
          </p>
        ) : (
          filteredWords.map((item) => (
            <div 
              key={item.id} 
              className="p-2 bg-muted/50 rounded-lg group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{item.word}</p>
                  <p className="text-xs text-muted-foreground line-clamp-3 mt-0.5">
                    {item.definition}
                  </p>
                </div>
                <button
                  onClick={() => onRemoveWord(item.id)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-destructive/10 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
            </div>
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
}
