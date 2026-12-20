import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TourStep {
  target: string; // CSS selector
  title: string;
  description: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  action?: () => void; // e.g. open sidebar, switch tab
}

interface GuidedTourProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSidebar: () => void;
  onSetActiveTab: (tab: "settings" | "dictionary" | "stats") => void;
  onShowView: (view: "start" | "reading") => void;
}

const TOUR_STEPS: TourStep[] = [
  {
    target: '[data-tour="text-input"]',
    title: 'Text Input',
    description: 'Paste or type text, upload a file, or enter a URL to load content for reading.',
    action: undefined, // will be set dynamically
  },
  {
    target: '[data-tour="settings-tab"]',
    title: 'Settings Panel',
    description: 'Customize your reading experience — fonts, spacing, themes, reading presets, and text-to-speech options.',
  },
  {
    target: '[data-tour="dictionary-tab"]',
    title: 'Saved Words',
    description: 'View words you\'ve saved while reading. Practice them with the built-in flashcard mode.',
  },
  {
    target: '[data-tour="stats-tab"]',
    title: 'Reading Stats',
    description: 'Track your reading sessions, words read, and vocabulary growth over time.',
  },
  {
    target: '[data-tour="reading-toolbar"]',
    title: 'Reading Toolbar',
    description: 'Control text-to-speech playback, adjust font size, and toggle dark/light mode — all without leaving the reading view.',
  },
  {
    target: '[data-tour="reading-view"]',
    title: 'Reading View',
    description: 'Your main reading area. Select any text to translate, define, simplify, or save it to your dictionary.',
  },
  {
    target: '[data-tour="translate-lang"]',
    title: 'Translation Language',
    description: 'Quickly switch the target language for translations from the Translate button in the reading toolbar — no need to open settings.',
  },
];

export function GuidedTour({ isOpen, onClose, onOpenSidebar, onSetActiveTab, onShowView }: GuidedTourProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Reset to step 0 every time the tour opens
  useEffect(() => {
    if (isOpen) {
      setCurrentStep(0);
      setHighlightRect(null);
    }
  }, [isOpen]);

  const step = TOUR_STEPS[currentStep];

  const prepareStep = useCallback((stepIndex: number) => {
    const s = TOUR_STEPS[stepIndex];
    // Ensure sidebar is open and correct tab is shown
    if (s.target.includes('settings-tab') || s.target.includes('dictionary-tab') || s.target.includes('stats-tab')) {
      onOpenSidebar();
    }
    if (s.target.includes('text-input')) onShowView('start');
    if (s.target.includes('reading-') || s.target.includes('translate-lang')) onShowView('reading');
    if (s.target.includes('settings-tab')) onSetActiveTab('settings');
    if (s.target.includes('dictionary-tab')) onSetActiveTab('dictionary');
    if (s.target.includes('stats-tab')) onSetActiveTab('stats');
  }, [onOpenSidebar, onSetActiveTab, onShowView]);

  const measureTarget = useCallback(() => {
    const el = document.querySelector(step.target);
    if (el) {
      const rect = el.getBoundingClientRect();
      setHighlightRect(rect);
    } else {
      setHighlightRect(null);
    }
  }, [step.target]);

  useEffect(() => {
    if (!isOpen) return;
    prepareStep(currentStep);
    // Small delay to allow DOM to update after tab switch
    const timer = setTimeout(measureTarget, 150);
    const handleResize = () => measureTarget();
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize, true);
    };
  }, [isOpen, currentStep, measureTarget, prepareStep]);

  if (!isOpen) return null;

  const handleNext = () => {
    if (currentStep < TOUR_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleClose();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleClose = () => {
    setCurrentStep(0);
    onClose();
  };

  // Calculate tooltip position
  const getTooltipStyle = (): React.CSSProperties => {
    if (!highlightRect) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };

    const padding = 16;
    const tooltipWidth = 320;
    const tooltipHeight = 180;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Try bottom first
    const bottomSpace = vh - highlightRect.bottom;
    const topSpace = highlightRect.top;
    const rightSpace = vw - highlightRect.right;
    const leftSpace = highlightRect.left;

    let top: number;
    let left: number;

    if (bottomSpace > tooltipHeight + padding) {
      top = highlightRect.bottom + padding;
      left = highlightRect.left + highlightRect.width / 2 - tooltipWidth / 2;
    } else if (topSpace > tooltipHeight + padding) {
      top = highlightRect.top - tooltipHeight - padding;
      left = highlightRect.left + highlightRect.width / 2 - tooltipWidth / 2;
    } else if (rightSpace > tooltipWidth + padding) {
      top = highlightRect.top + highlightRect.height / 2 - tooltipHeight / 2;
      left = highlightRect.right + padding;
    } else {
      top = highlightRect.top + highlightRect.height / 2 - tooltipHeight / 2;
      left = highlightRect.left - tooltipWidth - padding;
    }

    // Clamp to viewport
    left = Math.max(padding, Math.min(left, vw - tooltipWidth - padding));
    top = Math.max(padding, Math.min(top, vh - tooltipHeight - padding));

    return { top, left, width: tooltipWidth };
  };

  const highlightPadding = 8;

  return (
    <div className="fixed inset-0 z-[100]">
      {/* Overlay using clip-path to cut out the highlight area */}
      <svg className="absolute inset-0 w-full h-full" style={{ pointerEvents: 'none' }}>
        <defs>
          <mask id="tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {highlightRect && (
              <rect
                x={highlightRect.left - highlightPadding}
                y={highlightRect.top - highlightPadding}
                width={highlightRect.width + highlightPadding * 2}
                height={highlightRect.height + highlightPadding * 2}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0" y="0" width="100%" height="100%"
          fill="rgba(0,0,0,0.6)"
          mask="url(#tour-mask)"
          style={{ pointerEvents: 'auto' }}
          onClick={handleClose}
        />
      </svg>

      {/* Highlight border */}
      {highlightRect && (
        <div
          className="absolute border-2 border-primary rounded-xl pointer-events-none animate-pulse"
          style={{
            top: highlightRect.top - highlightPadding,
            left: highlightRect.left - highlightPadding,
            width: highlightRect.width + highlightPadding * 2,
            height: highlightRect.height + highlightPadding * 2,
            boxShadow: '0 0 0 4px hsl(var(--primary) / 0.3), 0 0 20px hsl(var(--primary) / 0.2)',
          }}
        />
      )}

      {/* Tooltip */}
      <div
        ref={tooltipRef}
        className="absolute bg-card border border-border rounded-xl shadow-2xl p-5 z-[101] animate-fade-in"
        style={getTooltipStyle()}
      >
        <button
          onClick={handleClose}
          className="absolute top-3 right-3 p-1 rounded-full hover:bg-muted transition-colors"
          aria-label="Close tour"
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </button>

        <div className="pr-6">
          <p className="text-xs text-primary font-medium mb-1">
            Step {currentStep + 1} of {TOUR_STEPS.length}
          </p>
          <h3 className="text-base font-bold mb-1.5">{step.title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
        </div>

        {/* Progress bar */}
        <div className="flex gap-1 mt-4 mb-3">
          {TOUR_STEPS.map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-1 rounded-full flex-1 transition-all",
                i <= currentStep ? "bg-primary" : "bg-muted"
              )}
            />
          ))}
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            disabled={currentStep === 0}
            className="h-8 px-3 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5 mr-1" />
            Back
          </Button>
          <Button
            size="sm"
            onClick={handleNext}
            className="h-8 px-4 text-xs"
          >
            {currentStep < TOUR_STEPS.length - 1 ? (
              <>
                Next
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </>
            ) : (
              'Finish'
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
