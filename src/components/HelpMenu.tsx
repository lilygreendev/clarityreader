import { safeLocal } from '@/lib/safeStorage';
import { useState } from "react";
import { Link } from "react-router-dom";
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
  const [analytics, setAnalytics] = useState(() => safeLocal.getItem("clearread-analytics-consent") === "yes");
  const items = [
    {
      icon: GraduationCap,
      title: "Start Interactive Tutorial",
      desc: "Walk through the app step by step",
      action: onStartTour,
      color: "primary" as const,
    },
    {
      icon: Video,
      title: "Watch Video Tutorials",
      desc: "Short videos explaining each feature",
      action: onShowVideos,
      color: "accent" as const,
    },
    {
      icon: Keyboard,
      title: "Keyboard Shortcuts",
      desc: "View all available keyboard shortcuts",
      action: onShowShortcuts,
      color: "primary" as const,
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="text-center">How can we help?</DialogTitle>
        </DialogHeader>
        <a className="underline text-sm min-h-11 flex items-center" href="/clarity-reader-extension.zip" download>Download browser extension</a>
        <Link className="underline text-sm min-h-11 flex items-center" to="/privacy">Privacy and data use</Link>
        <label className="text-sm flex gap-2 items-center min-h-11"><input type="checkbox" checked={analytics} onChange={e => {
          setAnalytics(e.target.checked); safeLocal.setItem('clearread-analytics-consent', e.target.checked ? 'yes' : 'no');
        }} />Allow optional extension usage analytics</label>
        <div className="grid gap-3 pt-2">
          {items.map((item, i) => (
            <button
              key={i}
              onClick={() => { onClose(); item.action(); }}
              className={`flex items-center gap-4 p-4 rounded-xl border-2 border-border bg-card 
                hover:border-primary hover:bg-primary/5 
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background
                transition-colors text-left`}
            >
              <div className={`w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0`}>
                <item.icon className="w-5 h-5 text-primary-strong" />
              </div>
              <div>
                <p className="font-semibold text-sm">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
