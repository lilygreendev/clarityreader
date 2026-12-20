import { Button } from '@/components/ui/button';
import { ChevronUp } from 'lucide-react';

interface ScrollToTopButtonProps {
  onClick: () => void;
}

export function ScrollToTopButton({ onClick }: ScrollToTopButtonProps) {
  return (
    <div className="absolute bottom-4 right-4 z-10">
      <Button
        variant="outline"
        size="icon"
        onClick={onClick}
        className="w-11 h-11 rounded-full shadow-lg bg-card hover:bg-muted border border-muted-foreground"
        title="Back to top"
        aria-label="Back to top"
      >
        <ChevronUp className="w-5 h-5" aria-hidden="true" />
      </Button>
    </div>
  );
}
