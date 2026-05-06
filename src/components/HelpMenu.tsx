import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GraduationCap, Video, Keyboard } from "lucide-react";

interface HelpMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onStartTour: () => void;
  onShowVideos: () => void;
  onShowShortcuts: () => void;
}

export function HelpMenu({ isOpen, onClose, onStartTour, onShowVideos, onShowShortcuts }: HelpMenuProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-center">How can we help?</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 pt-2">
          <button
            onClick={() => { onClose(); onStartTour(); }}
            className="flex items-center gap-4 p-4 rounded-xl border-2 border-border bg-card hover:border-primary hover:bg-primary/5 transition-colors text-left"
          >
            <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
              <GraduationCap className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-sm">Start Interactive Tutorial</p>
              <p className="text-xs text-muted-foreground">Walk through the app step by step</p>
            </div>
          </button>
          <button
            onClick={() => { onClose(); onShowVideos(); }}
            className="flex items-center gap-4 p-4 rounded-xl border-2 border-border bg-card hover:border-accent hover:bg-accent/5 transition-colors text-left"
          >
            <div className="w-11 h-11 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
              <Video className="w-5 h-5 text-accent" />
            </div>
            <div>
              <p className="font-semibold text-sm">Watch Video Tutorials</p>
              <p className="text-xs text-muted-foreground">Short videos explaining each feature</p>
            </div>
          </button>
          <button
            onClick={() => { onClose(); onShowShortcuts(); }}
            className="flex items-center gap-4 p-4 rounded-xl border-2 border-border bg-card hover:border-primary hover:bg-primary/5 transition-colors text-left"
          >
            <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Keyboard className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-sm">Keyboard Shortcuts</p>
              <p className="text-xs text-muted-foreground">View all available keyboard shortcuts</p>
            </div>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
