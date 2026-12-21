import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { supabase } from '@/integrations/supabase/client';
import { BookOpen, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { chunkText } from '@/utils/textProcessor';
import { cn } from '@/lib/utils';
import type { ReadingSettings } from '@/types/reading';
import { useIsMobile } from '@/hooks/use-mobile';

const DEFAULT_SETTINGS: ReadingSettings = {
  fontSize: 20,
  lineHeight: 1.8,
  letterSpacing: 0.5,
  wordSpacing: 2,
  fontFamily: 'Lexend',
  readingMode: 'default',
  focusMode: false,
  bionicReading: false,
  theme: 'light',
  columnWidth: 70,
  lastTranslateLang: 'es',
  isSimplified: false,
  highlightKeywords: false,
  voiceId: '',
  highlightColor: '#FFD700',
  showComplexIndicators: false,
};

export default function SharedReading() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [settings, setSettings] = useState<ReadingSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    if (!id) return;

    (async () => {
      const { data: rows, error: fetchError } = await supabase
        .rpc('get_shared_reading', { _id: id });
      const data = Array.isArray(rows) ? rows[0] : null;

      if (fetchError || !data) {
        setError('This shared reading was not found or has been removed.');
        setLoading(false);
        return;
      }

      setText(data.text);
      setTitle(data.title || '');
      if (data.settings && typeof data.settings === 'object') {
        setSettings({ ...DEFAULT_SETTINGS, ...(data.settings as Record<string, unknown>) } as ReadingSettings);
      }
      setLoading(false);
    })();
  }, [id]);

  const chunks = text ? chunkText(text) : [];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary-strong" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="text-center max-w-md">
          <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Reading not found</h1>
          <p className="text-muted-foreground mb-6">{error}</p>
          <Button onClick={() => navigate('/app')} className="gap-2">
            Open Clarity Reader <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    );
  }

  const fontStyle = {
    fontSize: `${settings.fontSize}px`,
    lineHeight: settings.lineHeight,
    letterSpacing: `${settings.letterSpacing}px`,
    wordSpacing: `${settings.wordSpacing}px`,
    fontFamily: settings.fontFamily === 'OpenDyslexic' ? 'OpenDyslexic, sans-serif' : `${settings.fontFamily}, sans-serif`,
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b border-border bg-card sticky top-0 z-40">
        <div className="max-w-4xl mx-auto flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <span className="text-sm font-bold font-display">Clarity Reader</span>
              <p className="text-[10px] text-muted-foreground">Shared Reading</p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigate('/app')} className="gap-1.5">
            Open in App <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </header>

      {/* Reading Content */}
      <main className="flex-1 overflow-y-auto">
        <Helmet>
          <link rel="canonical" href={`https://clarityreader.app/shared/${id}`} />
        </Helmet>
        <div
          className={cn("mx-auto", isMobile ? "px-4 py-6" : "px-8 py-10")}
          style={{ maxWidth: `${Math.min(settings.columnWidth, 80)}%`, minWidth: '320px' }}
        >
          <h1 className="text-2xl font-bold mb-6 text-foreground">{title || 'Shared reading'}</h1>
          <div style={fontStyle} className="text-foreground whitespace-pre-wrap">
            {chunks.map((chunk) => (
              <p key={chunk.id} className="mb-4">
                {chunk.content}
              </p>
            ))}
          </div>
        </div>
      </main>

      {/* Footer CTA */}
      <footer className="border-t border-border bg-muted/30 py-4 text-center">
        <p className="text-sm text-muted-foreground mb-2">
          Want to customize fonts, spacing, and use text-to-speech?
        </p>
        <Button size="sm" variant="outline" onClick={() => navigate('/app')} className="gap-1.5">
          Try Clarity Reader Free <ArrowRight className="w-4 h-4" />
        </Button>
      </footer>
    </div>
  );
}
