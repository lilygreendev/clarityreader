import { useState, memo, useCallback } from 'react';
import { SavedWord } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, RotateCcw, Shuffle, X, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FlashcardModeProps {
  words: SavedWord[];
  onClose: () => void;
}

export const FlashcardMode = memo(function FlashcardMode({ words, onClose }: FlashcardModeProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffledWords, setShuffledWords] = useState(words);
  const [knownWords, setKnownWords] = useState<Set<string>>(new Set());

  const currentWord = shuffledWords[currentIndex];

  const handleNext = useCallback(() => {
    if (currentIndex < shuffledWords.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setIsFlipped(false);
    }
  }, [currentIndex, shuffledWords.length]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
      setIsFlipped(false);
    }
  }, [currentIndex]);

  const handleShuffle = useCallback(() => {
    const shuffled = [...words].sort(() => Math.random() - 0.5);
    setShuffledWords(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
    setKnownWords(new Set());
  }, [words]);

  const handleMarkKnown = useCallback(() => {
    setKnownWords(prev => new Set(prev).add(currentWord.id));
    handleNext();
  }, [currentWord, handleNext]);

  const handleReset = useCallback(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setKnownWords(new Set());
  }, []);

  if (words.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-muted-foreground">No words saved yet. Add words to your dictionary first!</p>
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    );
  }

  const progress = ((currentIndex + 1) / shuffledWords.length) * 100;
  const knownCount = knownWords.size;

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-4">
          <h2 className="text-lg font-semibold">Flashcards</h2>
          <span className="text-sm text-muted-foreground">
            {currentIndex + 1} / {shuffledWords.length}
          </span>
          <span className="text-sm text-green-600">
            {knownCount} known
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleShuffle}>
            <Shuffle className="w-4 h-4 mr-1" />
            Shuffle
          </Button>
          <Button variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="w-4 h-4 mr-1" />
            Reset
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-muted">
        <div 
          className="h-full bg-primary transition-all duration-300" 
          style={{ width: `${progress}%` }} 
        />
      </div>

      {/* Flashcard */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div
          className={cn(
            "w-full max-w-lg aspect-[3/2] cursor-pointer perspective-1000",
            knownWords.has(currentWord.id) && "opacity-50"
          )}
          onClick={() => setIsFlipped(!isFlipped)}
        >
          <div className={cn(
            "relative w-full h-full transition-transform duration-500 transform-style-preserve-3d",
            isFlipped && "rotate-y-180"
          )}>
            {/* Front */}
            <div className="absolute inset-0 backface-hidden bg-card border-2 border-border rounded-2xl shadow-xl flex items-center justify-center p-8">
              <div className="text-center">
                <p className="text-3xl font-bold">{currentWord.word}</p>
                <p className="text-sm text-muted-foreground mt-4">Click to reveal definition</p>
              </div>
            </div>
            
            {/* Back */}
            <div className="absolute inset-0 backface-hidden bg-card border-2 border-primary rounded-2xl shadow-xl flex items-center justify-center p-8 rotate-y-180">
              <div className="text-center">
                <p className="text-lg font-medium mb-2">{currentWord.word}</p>
                <p 
                  className="text-sm text-muted-foreground leading-relaxed"
                  dangerouslySetInnerHTML={{ 
                    __html: currentWord.definition
                      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                      .replace(/\n/g, '<br />')
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 p-6 border-t border-border">
        <Button 
          variant="outline" 
          size="lg"
          onClick={handlePrev}
          disabled={currentIndex === 0}
        >
          <ChevronLeft className="w-5 h-5 mr-1" />
          Previous
        </Button>
        
        <Button 
          variant="default"
          size="lg"
          onClick={handleMarkKnown}
          className="bg-green-600 hover:bg-green-700"
          disabled={knownWords.has(currentWord.id)}
        >
          <Check className="w-5 h-5 mr-1" />
          I Know This
        </Button>

        <Button 
          variant="outline" 
          size="lg"
          onClick={handleNext}
          disabled={currentIndex === shuffledWords.length - 1}
        >
          Next
          <ChevronRight className="w-5 h-5 ml-1" />
        </Button>
      </div>
    </div>
  );
});
