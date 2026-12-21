import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const SHORTCUTS = [
  { keys: ["Space"], description: "Play / Pause speech" },
  { keys: ["Escape"], description: "Close selection tools / Stop speech" },
  { keys: ["→"], description: "Skip forward in TTS" },
  { keys: ["←"], description: "Skip backward in TTS" },
  { keys: ["↓", "J"], description: "Next paragraph" },
  { keys: ["↑", "K"], description: "Previous paragraph" },
  { keys: ["Ctrl", "B"], description: "Toggle sidebar" },
  { keys: ["?"], description: "Show keyboard shortcuts" },
];

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
        </DialogHeader>
        <DialogDescription className="sr-only">
          List of keyboard shortcuts available in the reading view.
        </DialogDescription>
        <div className="space-y-1 pt-2" role="list" aria-label="Keyboard shortcuts">
          {SHORTCUTS.map((shortcut, i) => (
            <div
              key={i}
              role="listitem"
              className="flex items-center justify-between py-2.5 px-2 rounded-lg hover:bg-muted/50 transition-colors"
            >
              <span className="text-sm text-foreground">{shortcut.description}</span>
              <div className="flex items-center gap-1 flex-shrink-0 ml-4">
                {shortcut.keys.map((key, j) => (
                  <span key={j} className="inline-flex items-center">
                    {j > 0 && <span className="text-xs text-muted-foreground mx-1">/</span>}
                    <kbd className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-mono font-medium bg-muted border border-border rounded-md text-foreground shadow-sm">
                      {key}
                    </kbd>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-border mt-2">
          <p className="text-xs text-muted-foreground">
            Shortcuts are disabled when typing in text fields.
          </p>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
