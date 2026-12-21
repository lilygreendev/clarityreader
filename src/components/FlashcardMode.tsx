import { useState, memo, useCallback } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { SavedWord } from '@/types/reading';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, RotateCcw, Shuffle, X, Check, Sparkles, Brain } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';
import { sanitizeHtml } from '@/utils/textProcessor';

interface FlashcardModeProps {
  words: SavedWord[];
  onClose: () => void;
}

export const FlashcardMode = memo(function FlashcardMode({ words, onClose }: FlashcardModeProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffledWords, setShuffledWords] = useState(words);
  const [knownWords, setKnownWords] = useState<Set<string>>(new Set());
  const [learningWords, setLearningWords] = useState<Set<string>>(new Set());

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
    setLearningWords(new Set());
  }, [words]);

  const handleMarkKnown = useCallback(() => {
    setKnownWords(prev => new Set(prev).add(currentWord.id));
    setLearningWords(prev => {
      const next = new Set(prev);
      next.delete(currentWord.id);
      return next;
    });
    handleNext();
  }, [currentWord, handleNext]);

  const handleMarkLearning = useCallback(() => {
    setLearningWords(prev => new Set(prev).add(currentWord.id));
    setKnownWords(prev => {
      const next = new Set(prev);
      next.delete(currentWord.id);
      return next;
    });
    handleNext();
  }, [currentWord, handleNext]);

  const handleReset = useCallback(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setKnownWords(new Set());
    setLearningWords(new Set());
  }, []);

  if (words.length === 0) {
    return (
      <DialogPrimitive.Root open onOpenChange={open => !open && onClose()}><DialogPrimitive.Portal>
      <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 bg-background flex items-center justify-center">
        <div className="text-center space-y-6 p-8 max-w-md bg-card rounded-xl border border-border">
          <div className="w-20 h-20 mx-auto rounded-full bg-muted flex items-center justify-center">
            <Brain className="w-10 h-10 text-muted-foreground" />
          </div>
          <div>
            <DialogPrimitive.Title className="text-2xl font-bold mb-2">No Flashcards Yet</DialogPrimitive.Title>
            <p className="text-muted-foreground">
              Add words to your dictionary while reading to create flashcards for practice.
            </p>
          </div>
          <Button onClick={onClose} size="lg">
            Start Reading
          </Button>
        </div>
      </DialogPrimitive.Content>
      </DialogPrimitive.Portal></DialogPrimitive.Root>
    );
  }

  const progress = ((currentIndex + 1) / shuffledWords.length) * 100;
  const knownCount = knownWords.size;
  const learningCount = learningWords.size;
  const remainingCount = shuffledWords.length - knownCount - learningCount;

  const getCardStatus = () => {
    if (knownWords.has(currentWord.id)) return 'known';
    if (learningWords.has(currentWord.id)) return 'learning';
    return 'new';
  };

  const cardStatus = getCardStatus();

  return (
    <DialogPrimitive.Root open onOpenChange={open => !open && onClose()}><DialogPrimitive.Portal>
    <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 bg-background flex flex-col overflow-y-auto">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-6 py-4 border-b border-border/50 bg-card/50 backdrop-blur-sm">
        <div className="flex items-center gap-6 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-primary to-primary/70 items-center justify-center">
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <DialogPrimitive.Title className="text-lg font-bold">Flashcards</DialogPrimitive.Title>
              <p className="text-xs text-muted-foreground">
                Card {currentIndex + 1} of {shuffledWords.length}
              </p>
            </div>
          </div>
          
          {/* Stats pills */}
          <div className="hidden sm:flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-green-500/15 text-foreground text-xs font-medium">
              {knownCount} mastered
            </span>
            <span className="px-3 py-1 rounded-full bg-amber-500/15 text-foreground text-xs font-medium">
              {learningCount} learning
            </span>
            <span className="px-3 py-1 rounded-full bg-muted text-muted-foreground text-xs font-medium">
              {remainingCount} remaining
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={handleShuffle} aria-label="Shuffle" className="gap-2 min-h-11">
            <Shuffle className="w-4 h-4" />
            <span className="hidden sm:inline">Shuffle</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleReset} aria-label="Reset" className="gap-2 min-h-11">
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Reset</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close flashcards" className="h-11 w-11">
            <X className="w-5 h-5" />
          </Button>
        </div>
      </header>

      {/* Progress bar */}
      <div className="px-3 sm:px-6 py-3">
        <Progress value={progress} className="h-2" />
      </div>

      {/* Flashcard area */}
      <div className="flex-1 flex items-center justify-center p-3 sm:p-6">
        <div
          role="button"
          tabIndex={0}
          aria-pressed={isFlipped}
          aria-label={isFlipped ? undefined : `${currentWord.word}. Show the definition`}
          className="w-full max-w-2xl cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
          onClick={() => setIsFlipped(!isFlipped)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsFlipped(!isFlipped); } }}
        >
          <div className="perspective-1000">
            <div className={cn(
              "relative w-full aspect-[4/5] sm:aspect-[16/10] transition-transform duration-500 transform-style-preserve-3d",
              isFlipped && "rotate-y-180"
            )}>
              {/* Front */}
              <div aria-hidden={isFlipped} className={cn(
                "absolute inset-0 backface-hidden rounded-3xl shadow-2xl flex flex-col items-center justify-center p-10",
                "bg-gradient-to-br from-card via-card to-card/90 border-2",
                cardStatus === 'known' && "border-green-500/50",
                cardStatus === 'learning' && "border-amber-500/50",
                cardStatus === 'new' && "border-border"
              )}>
                {cardStatus !== 'new' && (
                  <div className={cn(
                    "absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-medium",
                    cardStatus === 'known' && "bg-green-500/15 text-foreground",
                    cardStatus === 'learning' && "bg-amber-500/15 text-foreground"
                  )}>
                    {cardStatus === 'known' ? 'Mastered' : 'Learning'}
                  </div>
                )}
                <div className="text-center">
                  <p className="text-4xl sm:text-5xl font-bold mb-6 bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                    {currentWord.word}
                  </p>
                  <p className="text-sm text-muted-foreground flex items-center justify-center gap-2">
                    <span className="w-8 h-[1px] bg-border"></span>
                    tap to reveal
                    <span className="w-8 h-[1px] bg-border"></span>
                  </p>
                </div>
              </div>
              
              {/* Back */}
              <div aria-hidden={!isFlipped} className={cn(
                "absolute inset-0 backface-hidden rounded-3xl shadow-2xl flex flex-col items-center justify-center p-4 sm:p-10 rotate-y-180 overflow-y-auto",
                "bg-gradient-to-br from-primary/5 via-card to-card border-2 border-primary/30"
              )}>
                <div className="text-center max-w-md">
                  <p className="text-xl font-semibold text-primary-strong mb-4">{currentWord.word}</p>
                  <div className="h-[1px] w-16 bg-gradient-to-r from-transparent via-primary/50 to-transparent mx-auto mb-4"></div>
                  <p 
                    className="text-base leading-relaxed text-foreground/80"
                    dangerouslySetInnerHTML={{ 
                      __html: sanitizeHtml(
                        currentWord.definition
                          .replace(/\*\*([^*]+)\*\*/g, '<strong class="text-foreground">$1</strong>')
                          .replace(/\n/g, '<br />')
                      )
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <footer className="px-3 sm:px-6 py-4 sm:py-6 border-t border-border/50 bg-card/50 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 max-w-2xl mx-auto">
          <Button 
            variant="outline" 
            size="lg"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="px-3 sm:px-6"
          >
            <ChevronLeft className="w-5 h-5 mr-1" />
            Back
          </Button>
          
          <Button 
            variant="outline"
            size="lg"
            onClick={handleMarkLearning}
            className="px-3 sm:px-6 border-amber-500/60 hover:bg-amber-500/10 hover:text-foreground"
          >
            <Brain className="w-5 h-5 mr-2" />
            Still Learning
          </Button>

          <Button 
            size="lg"
            onClick={handleMarkKnown}
            className="px-3 sm:px-6 bg-green-700 text-white hover:bg-green-800"
          >
            <Check className="w-5 h-5 mr-2" />
            Got It!
          </Button>

          <Button 
            variant="outline" 
            size="lg"
            onClick={handleNext}
            disabled={currentIndex === shuffledWords.length - 1}
            className="px-3 sm:px-6"
          >
            Skip
            <ChevronRight className="w-5 h-5 ml-1" />
          </Button>
        </div>
      </footer>
    </DialogPrimitive.Content>
    </DialogPrimitive.Portal></DialogPrimitive.Root>
  );
});
