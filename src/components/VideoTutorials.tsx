import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Play, Clock, ArrowLeft, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TutorialVideo {
  id: string;
  title: string;
  description: string;
  duration: string;
  videoUrl?: string;
  thumbnail?: string;
}

const TUTORIAL_VIDEOS: TutorialVideo[] = [
  {
    id: "full-overview",
    title: "Full Overview — Clarity Reader Trailer",
    description: "A 45-second tour of everything Clarity Reader can do.",
    duration: "0:45",
  },
  {
    id: "getting-started",
    title: "Getting Started",
    description: "How to paste text, upload files, or import from a URL.",
    duration: "0:30",
  },
  {
    id: "reading-modes",
    title: "Accessibility & Reading Modes",
    description: "Switch between Dyslexia, ADHD, and Low Vision presets.",
    duration: "0:30",
  },
  {
    id: "voices-tts",
    title: "Voices & Read-Aloud",
    description: "Choose a TTS engine, pick a voice, and listen to your text.",
    duration: "0:30",
  },
  {
    id: "smart-tools",
    title: "Smart Tools",
    description: "Translate, simplify, and define words with one click.",
    duration: "0:30",
  },
  {
    id: "sessions-flashcards",
    title: "Sessions & Flashcards",
    description: "Save reading sessions and study vocabulary with flashcards.",
    duration: "0:30",
  },
];

interface VideoTutorialsProps {
  isOpen: boolean;
  onClose: () => void;
}

export function VideoTutorials({ isOpen, onClose }: VideoTutorialsProps) {
  const [activeVideo, setActiveVideo] = useState<TutorialVideo | null>(null);

  const handleClose = () => {
    setActiveVideo(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          {activeVideo ? (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setActiveVideo(null)}>
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <DialogTitle className="text-base">{activeVideo.title}</DialogTitle>
            </div>
          ) : (
            <DialogTitle>Video Tutorials</DialogTitle>
          )}
        </DialogHeader>

        {activeVideo ? (
          <div className="space-y-3">
            {activeVideo.videoUrl ? (
              <div className="rounded-lg overflow-hidden bg-muted aspect-video">
                <video
                  src={activeVideo.videoUrl}
                  controls
                  autoPlay
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="rounded-lg bg-muted aspect-video flex items-center justify-center">
                <p className="text-sm text-muted-foreground">Video coming soon</p>
              </div>
            )}
            <p className="text-sm text-muted-foreground">{activeVideo.description}</p>
          </div>
        ) : (
          <div className="grid gap-2 pt-1">
            {TUTORIAL_VIDEOS.map((video) => (
              <button
                key={video.id}
                onClick={() => setActiveVideo(video)}
                className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors text-left group"
              >
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/20 transition-colors">
                  <Play className="w-4 h-4 text-primary-strong" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">{video.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{video.description}</p>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground flex-shrink-0">
                  <Clock className="w-3 h-3" />
                  {video.duration}
                </div>
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
