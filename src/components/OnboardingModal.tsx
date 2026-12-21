import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { 
  BookOpen, 
  Type, 
  Palette, 
  Sparkles, 
  Languages,
  ChevronRight,
  X
} from 'lucide-react';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const steps = [
  {
    icon: BookOpen,
    title: 'Welcome to Clarity Reader',
    description: 'A reading tool designed to make text easier to understand for everyone.',
  },
  {
    icon: Type,
    title: 'Adjustable Reading',
    description: 'Change font size, spacing, and line height to find your perfect reading comfort.',
  },
  {
    icon: Palette,
    title: 'Color Modes',
    description: 'Switch between warm, light, dark, or high-contrast themes for comfortable reading.',
  },
  {
    icon: Sparkles,
    title: 'Simplify Text',
    description: 'Turn on simplification to convert complex sentences into easier ones automatically.',
  },
  {
    icon: Languages,
    title: 'Select & Explore',
    description: 'Highlight any text to translate, define, or get a simplified version instantly.',
  },
];

export function OnboardingModal({ isOpen, onClose }: OnboardingModalProps) {
  const [currentStep, setCurrentStep] = useState(0);

  if (!isOpen) return null;

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onClose();
    }
  };

  const CurrentIcon = steps[currentStep].icon;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onCloseAutoFocus={e => {
        e.preventDefault();
        const mobile = window.innerWidth < 768;
        const target = document.querySelector<HTMLElement>(mobile ? '[aria-label="Expand sidebar"]' : '[aria-label="Reading text"]');
        target?.focus();
      }} aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto w-[calc(100%-2rem)] p-0">
      <div className="relative w-full max-w-md mx-4 bg-card rounded-2xl shadow-2xl overflow-hidden animate-slide-up">
        {/* Content */}
        <div className="p-8 pt-12">
          {/* Icon */}
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-primary/10 flex items-center justify-center">
            <CurrentIcon className="w-10 h-10 text-primary-strong" />
          </div>

          {/* Text */}
          <DialogTitle className="text-2xl font-bold text-center mb-3 font-display">
            {steps[currentStep].title}
          </DialogTitle>
          <p className="text-muted-foreground text-center text-lg leading-relaxed font-reading">
            {steps[currentStep].description}
          </p>
        </div>

        {/* Progress & Actions */}
        <div className="px-8 pb-8">
          {/* Progress dots */}
          <div className="flex justify-center gap-2 mb-6">
            {steps.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentStep(index)}
                className={`w-2.5 h-2.5 rounded-full transition-all ${
                  index === currentStep 
                    ? 'bg-primary w-8' 
                    : 'bg-muted hover:bg-muted-foreground/30'
                }`}
                aria-label={`Go to step ${index + 1}`}
              />
            ))}
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={onClose}
            >
              Skip
            </Button>
            <Button
              className="flex-1"
              onClick={handleNext}
            >
              {currentStep < steps.length - 1 ? (
                <>
                  Next
                  <ChevronRight className="w-4 h-4" />
                </>
              ) : (
                'Get Started'
              )}
            </Button>
          </div>
        </div>
      </div>
      </DialogContent>
    </Dialog>
  );
}
