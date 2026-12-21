import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Cloud, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface CloudImportProps {
  onTextExtracted: (text: string, fileName: string) => void;
}

type CloudProvider = 'google-drive' | 'onedrive' | 'dropbox' | 'notion';

interface ProviderInfo {
  id: CloudProvider;
  label: string;
  pattern: RegExp;
  icon: string;
}

const PROVIDERS: ProviderInfo[] = [
  {
    id: 'google-drive',
    label: 'Google Drive',
    pattern: /^https:\/\/(drive\.google\.com|docs\.google\.com)\/.+/i,
    icon: '📁',
  },
  {
    id: 'onedrive',
    label: 'OneDrive',
    pattern: /^https:\/\/(1drv\.ms|onedrive\.live\.com|.*\.sharepoint\.com)\/.+/i,
    icon: '☁️',
  },
  {
    id: 'dropbox',
    label: 'Dropbox',
    pattern: /^https:\/\/(www\.)?dropbox\.com\/.+/i,
    icon: '📦',
  },
  {
    id: 'notion',
    label: 'Notion',
    pattern: /^https:\/\/(www\.)?notion\.(so|site)\/.+/i,
    icon: '📝',
  },
];

export function CloudImport({ onTextExtracted }: CloudImportProps) {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [detectedProvider, setDetectedProvider] = useState<ProviderInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUrlChange = useCallback((value: string) => {
    setUrl(value);
    setError(null);
    if (!value.trim()) {
      setDetectedProvider(null);
      return;
    }
    const match = PROVIDERS.find((p) => p.pattern.test(value.trim()));
    setDetectedProvider(match || null);
  }, []);

  const handleImport = useCallback(async () => {
    const trimmed = url.trim();
    if (!trimmed) return;

    if (!detectedProvider) {
      setError('Unsupported URL. Paste a Google Drive, OneDrive, Dropbox, or Notion share link.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Use the existing extract-url edge function to fetch content
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

      const response = await fetch(`${supabaseUrl}/functions/v1/extract-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supabaseKey}`,
        },
        body: JSON.stringify({ url: trimmed }),
      });

      if (!response.ok) {
        throw new Error('Could not fetch content from this link. Make sure the file is shared publicly.');
      }

      const data = await response.json();

      if (data?.text) {
        onTextExtracted(data.text, detectedProvider.label + ' Import');
        toast.success(`Imported from ${detectedProvider.label}`);
        setUrl('');
        setDetectedProvider(null);
      } else {
        throw new Error('No text could be extracted from this link.');
      }
    } catch (err: any) {
      console.error('Cloud import error:', err);
      setError(err.message || 'Failed to import. Make sure the link is publicly accessible.');
    } finally {
      setIsLoading(false);
    }
  }, [url, detectedProvider, onTextExtracted]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="w-full min-h-11 text-xs gap-1.5">
          <Cloud className="w-3 h-3" />
          Import from Cloud
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="start">
        <div className="space-y-3">
          <div>
            <h4 className="font-semibold text-sm mb-1">Import from Cloud</h4>
            <p className="text-xs text-muted-foreground">
              Paste a public share link from Google Drive, OneDrive, Dropbox, or Notion.
            </p>
          </div>

          <div className="flex gap-3 justify-center">
            {PROVIDERS.map((p) => (
              <span
                key={p.id}
                className="text-lg"
                title={p.label}
              >
                {p.icon}
              </span>
            ))}
          </div>

          <Input
            value={url}
            onChange={(e) => handleUrlChange(e.target.value)}
            placeholder="https://drive.google.com/file/d/..."
            className="text-xs h-9"
            disabled={isLoading}
          />

          {detectedProvider && (
            <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Detected: {detectedProvider.label}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-1.5 text-xs text-destructive">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
              {error}
            </div>
          )}

          <Button
            size="sm"
            onClick={handleImport}
            disabled={isLoading || !url.trim()}
            className="w-full gap-1.5"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Cloud className="w-4 h-4" />
            )}
            {isLoading ? 'Importing...' : 'Import'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
