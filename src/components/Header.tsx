import { Button } from '@/components/ui/button';
import { BookOpen, HelpCircle, Settings, PanelLeftClose, PanelLeft } from 'lucide-react';

interface HeaderProps {
  onShowOnboarding: () => void;
  showSettings: boolean;
  onToggleSettings: () => void;
}

export function Header({ onShowOnboarding, showSettings, onToggleSettings }: HeaderProps) {
  return (
    <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-40">
      <div className="px-4 sm:px-6">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-display leading-none">ClearRead</h1>
              <p className="text-xs text-muted-foreground">Accessible Reading Tool</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={onShowOnboarding}
              className="text-muted-foreground h-9 px-3"
            >
              <HelpCircle className="w-4 h-4 mr-2" />
              Help
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onToggleSettings}
              className="text-muted-foreground h-9 px-3"
            >
              {showSettings ? (
                <>
                  <PanelLeftClose className="w-4 h-4 mr-2" />
                  Hide Settings
                </>
              ) : (
                <>
                  <PanelLeft className="w-4 h-4 mr-2" />
                  Show Settings
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
