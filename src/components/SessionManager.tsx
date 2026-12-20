import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ReadingSession, Annotation, SessionHighlight } from '@/types/reading';
import { 
  Save, 
  FolderOpen, 
  Trash2, 
  Clock,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { toast } from 'sonner';

interface SessionManagerProps {
  sessions: ReadingSession[];
  currentSession: ReadingSession | null;
  onSave: (name: string, text: string, annotations: Annotation[], highlights: SessionHighlight[]) => void;
  onLoad: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  currentText: string;
  currentAnnotations: Annotation[];
  currentHighlights: SessionHighlight[];
  defaultExpanded?: boolean;
}

export function SessionManager({ 
  sessions, 
  currentSession, 
  onSave, 
  onLoad, 
  onDelete, onRename,
  currentText,
  currentAnnotations,
  currentHighlights,
  defaultExpanded = false,
}: SessionManagerProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const handleSave = () => {
    if (!currentText.trim()) {
      toast.error('No text to save');
      return;
    }
    const name = `Session ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    onSave(name, currentText, currentAnnotations, currentHighlights);
    toast.success('Session saved with annotations and highlights');
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Sessions ({sessions.length})
          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleSave}
          disabled={!currentText.trim()}
          className="min-h-11 px-3 text-sm"
        >
          <Save className="w-4 h-4 mr-1" />
          Save
        </Button>
      </div>

      {isExpanded && sessions.length > 0 && (
        <div className="space-y-1 max-h-[50vh] overflow-y-auto">
          {sessions.map(session => (
            <div 
              key={session.id}
              className={`flex items-center justify-between p-2 rounded-md text-sm ${
                currentSession?.id === session.id 
                  ? 'bg-primary/10 border border-primary/20' 
                  : 'bg-muted/50 hover:bg-muted'
              }`}
            >
              <button
                onClick={() => onLoad(session.id)}
                className="flex-1 min-h-11 text-left truncate pr-2"
              >
                <span className="font-medium block truncate">{session.name}</span>
                <span className="text-muted-foreground flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />
                  {formatDate(session.updatedAt)}
                </span>
              </button>
              <Button variant="ghost" size="sm" aria-label={`Rename ${session.name}`} onClick={() => {
                const name = window.prompt('Session name', session.name)?.trim();
                if (name) onRename(session.id, name);
              }}>Rename</Button>
              <Button
                aria-label={`Delete ${session.name}`}
                variant="ghost"
                size="sm"
                onClick={() => onDelete(session.id)}
                className="h-11 w-11 p-0 text-destructive hover:text-destructive shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
