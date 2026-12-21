import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { 
  Type, 
  Brain, 
  Eye, 
  Sun,
  ChevronRight,
  X,
  Sparkles
} from 'lucide-react';
import { READING_MODE_PRESETS, ReadingSettings } from '@/types/reading';
import { cn } from '@/lib/utils';

interface InitialSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPreset: (presetId: string) => void;
  currentPreset: string;
}

const presetIcons: Record<string, React.ElementType> = {
  'default': Sun,
  'dyslexia': Type,
  'adhd': Brain,
  'low-vision': Eye,
};

const presetColors: Record<string, string> = {
  'default': 'text-amber-500 bg-amber-500/20',
  'dyslexia': 'text-purple-500 bg-purple-500/20',
  'adhd': 'text-green-500 bg-green-500/20',
  'low-vision': 'text-blue-500 bg-blue-500/20',
};

export function InitialSetupModal({ isOpen, onClose, onSelectPreset, currentPreset }: InitialSetupModalProps) {
  const [selectedPreset, setSelectedPreset] = useState(currentPreset);

  useEffect(() => {
    setSelectedPreset(currentPreset);
  }, [currentPreset]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onSelectPreset(selectedPreset);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onCloseAutoFocus={e => {
        e.preventDefault();
        const mobile = window.innerWidth < 768;
        const target = document.querySelector<HTMLElement>(mobile ? '[aria-label="Expand sidebar"]' : '[aria-label="Reading text"]');
        target?.focus();
      }} aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto w-[calc(100%-2rem)] p-0">
      <div className="relative w-full max-w-lg mx-4 bg-card rounded-2xl shadow-2xl overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="p-8 pb-4 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Sparkles className="w-8 h-8 text-primary-strong" />
          </div>
          <DialogTitle className="text-2xl font-bold font-display mb-2">Welcome to Clarity Reader</DialogTitle>
          <p className="text-muted-foreground font-reading">
            Choose a reading mode that suits your needs. You can always change this later in settings.
          </p>
        </div>

        {/* Presets Grid */}
        <div className="px-8 pb-4">
          <div className="grid grid-cols-2 gap-3">
            {READING_MODE_PRESETS.map((preset) => {
              const Icon = presetIcons[preset.id] || Sun;
              const colorClasses = presetColors[preset.id] || 'text-primary-strong bg-primary/20';
              const isSelected = selectedPreset === preset.id;
              
              return (
                <button
                  key={preset.id}
                  onClick={() => setSelectedPreset(preset.id)}
                  className={cn(
                    "p-4 rounded-xl border-2 text-left transition-all hover:shadow-md",
                    isSelected 
                      ? "border-primary bg-primary/5 shadow-md" 
                      : "border-border hover:border-primary/50"
                  )}
                >
                  <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center mb-3", colorClasses)}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-sm mb-1">{preset.name}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{preset.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="px-8 pb-8 pt-4">
          <div className="flex gap-3">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={onClose}
            >
              Skip for now
            </Button>
            <Button
              className="flex-1"
              onClick={handleConfirm}
            >
              Get Started
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </div>
      </div>
      </DialogContent>
    </Dialog>
  );
}
