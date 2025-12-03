import { Button } from '@/components/ui/button';
import { BookOpen, HelpCircle } from 'lucide-react';

interface HeaderProps {
  onShowOnboarding: () => void;
}

export function Header({ onShowOnboarding }: HeaderProps) {
  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-40">
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-display">ClearRead</h1>
              <p className="text-xs text-muted-foreground">Reading made easier</p>
            </div>
          </div>

          {/* Actions */}
          <Button
            variant="ghost"
            size="sm"
            onClick={onShowOnboarding}
            className="text-muted-foreground"
          >
            <HelpCircle className="w-4 h-4 mr-2" />
            Help
          </Button>
        </div>
      </div>
    </header>
  );
}
