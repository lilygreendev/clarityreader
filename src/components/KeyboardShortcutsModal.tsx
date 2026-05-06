import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SHORTCUTS = [
  { keys: ["Space"], description: "Play / Pause speech" },
  { keys: ["Escape"], description: "Stop speech" },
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
        <div className="space-y-1 pt-2">
          {SHORTCUTS.map((shortcut, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-2 px-1 rounded hover:bg-muted/50"
            >
              <span className="text-sm text-foreground">{shortcut.description}</span>
              <div className="flex items-center gap-1">
                {shortcut.keys.map((key, j) => (
                  <span key={j}>
                    {j > 0 && <span className="text-xs text-muted-foreground mx-1">/</span>}
                    <kbd className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-medium bg-muted border border-border rounded-md text-foreground shadow-sm">
                      {key}
                    </kbd>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Shortcuts are disabled when typing in text fields.
        </p>
      </DialogContent>
    </Dialog>
  );
}
