import { memo } from 'react';
import { Button } from '@/components/ui/button';
import { Download, FileJson, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { SavedWord, Annotation, ReadingSession } from '@/types/reading';
import { Highlight } from '@/hooks/useHighlights';

interface ExportPanelProps {
  sessions: ReadingSession[];
  savedWords: SavedWord[];
  annotations: Annotation[];
  highlights: Highlight[];
}

export const ExportPanel = memo(function ExportPanel({
  sessions,
  savedWords,
  annotations,
  highlights,
}: ExportPanelProps) {
  const exportAsJSON = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      sessions,
      dictionary: savedWords,
      annotations,
      highlights,
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearread-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Data exported as JSON');
  };

  const exportAsPDF = () => {
    // Create printable HTML content
    let content = `
      <html>
      <head>
        <title>ClearRead Export</title>
        <style>
          body { font-family: Georgia, serif; max-width: 800px; margin: 40px auto; padding: 20px; line-height: 1.6; }
          h1 { color: #333; border-bottom: 2px solid #333; padding-bottom: 10px; }
          h2 { color: #555; margin-top: 30px; }
          h3 { color: #666; margin-top: 20px; }
          .word { margin-bottom: 15px; padding: 10px; background: #f5f5f5; border-radius: 4px; }
          .word-title { font-weight: bold; font-size: 1.1em; }
          .definition { margin-top: 5px; color: #555; }
          .highlight { background: #fff3cd; padding: 2px 5px; border-radius: 2px; }
          .annotation { border-left: 3px solid #f59e0b; padding-left: 10px; margin: 10px 0; }
          .session { border: 1px solid #ddd; padding: 15px; margin: 10px 0; border-radius: 4px; }
          .meta { color: #888; font-size: 0.85em; }
        </style>
      </head>
      <body>
        <h1>ClearRead Export</h1>
        <p class="meta">Exported on ${new Date().toLocaleDateString()}</p>
    `;

    // Dictionary
    if (savedWords.length > 0) {
      content += `<h2>Dictionary (${savedWords.length} words)</h2>`;
      savedWords.forEach(word => {
        content += `
          <div class="word">
            <div class="word-title">${word.word}</div>
            <div class="definition">${word.definition.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')}</div>
          </div>
        `;
      });
    }

    // Highlights
    if (highlights.length > 0) {
      content += `<h2>Highlights (${highlights.length})</h2><ul>`;
      highlights.forEach(h => {
        content += `<li><span class="highlight">${h.text}</span></li>`;
      });
      content += `</ul>`;
    }

    // Annotations
    if (annotations.length > 0) {
      content += `<h2>Annotations (${annotations.length})</h2>`;
      annotations.forEach(ann => {
        content += `
          <div class="annotation">
            <div class="meta">"${ann.highlightedText.slice(0, 50)}..."</div>
            <div>${ann.note}</div>
          </div>
        `;
      });
    }

    // Sessions
    if (sessions.length > 0) {
      content += `<h2>Reading Sessions (${sessions.length})</h2>`;
      sessions.forEach(session => {
        content += `
          <div class="session">
            <h3>${session.name}</h3>
            <p class="meta">Created: ${new Date(session.createdAt).toLocaleDateString()}</p>
            <p>${session.text.slice(0, 500)}${session.text.length > 500 ? '...' : ''}</p>
          </div>
        `;
      });
    }

    content += `</body></html>`;

    // Open print dialog
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(content);
      printWindow.document.close();
      printWindow.print();
      toast.success('Print dialog opened');
    } else {
      toast.error('Please allow popups to export as PDF');
    }
  };

  const totalItems = sessions.length + savedWords.length + annotations.length + highlights.length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Download className="w-4 h-4 text-primary" />
        <h2 className="text-base font-semibold">Export Data</h2>
      </div>

      <p className="text-xs text-muted-foreground">
        Export your reading sessions, dictionary, annotations, and highlights.
      </p>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2 bg-muted/50 rounded">
          <p className="text-muted-foreground">Sessions</p>
          <p className="font-semibold">{sessions.length}</p>
        </div>
        <div className="p-2 bg-muted/50 rounded">
          <p className="text-muted-foreground">Dictionary</p>
          <p className="font-semibold">{savedWords.length}</p>
        </div>
        <div className="p-2 bg-muted/50 rounded">
          <p className="text-muted-foreground">Annotations</p>
          <p className="font-semibold">{annotations.length}</p>
        </div>
        <div className="p-2 bg-muted/50 rounded">
          <p className="text-muted-foreground">Highlights</p>
          <p className="font-semibold">{highlights.length}</p>
        </div>
      </div>

      {/* Export buttons */}
      <div className="space-y-2">
        <Button
          variant="outline"
          size="sm"
          onClick={exportAsJSON}
          disabled={totalItems === 0}
          className="w-full h-9 text-xs"
        >
          <FileJson className="w-4 h-4 mr-2" />
          Export as JSON
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={exportAsPDF}
          disabled={totalItems === 0}
          className="w-full h-9 text-xs"
        >
          <FileText className="w-4 h-4 mr-2" />
          Export as PDF (Print)
        </Button>
      </div>

      {totalItems === 0 && (
        <p className="text-xs text-muted-foreground text-center">
          No data to export yet. Start reading to create content!
        </p>
      )}
    </div>
  );
});
