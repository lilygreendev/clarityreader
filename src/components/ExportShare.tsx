import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Download, Share2, Link2, Check, Loader2 } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { ReadingSettings } from '@/types/reading';

interface ExportShareProps {
  currentText: string;
  settings: ReadingSettings;
  hasContent: boolean;
  isMobile?: boolean;
}

export function ExportShare({ currentText, settings, hasContent, isMobile = false }: ExportShareProps) {
  const [isSharing, setIsSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleExportTxt = useCallback(() => {
    if (!currentText) return;
    const blob = new Blob([currentText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clarity-reader-export.txt';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Text exported');
  }, [currentText]);

  const handleShare = useCallback(async () => {
    if (!currentText) return;
    setIsSharing(true);
    try {
      const { data, error } = await supabase
        .from('shared_readings')
        .insert({
          text: currentText.substring(0, 50000), // limit size
          settings: settings as any,
          title: currentText.substring(0, 60).split('\n')[0] || 'Shared Reading',
        })
        .select('id')
        .single();

      if (error) throw error;

      const url = `${window.location.origin}/shared/${data.id}`;
      setShareUrl(url);
      
      // Try native share first on mobile
      if (navigator.share && isMobile) {
        await navigator.share({
          title: 'Clarity Reader — Shared Reading',
          text: 'Check out this reading view with accessibility settings:',
          url,
        });
      }
    } catch (err: any) {
      console.error('Share error:', err);
      toast.error('Failed to create share link');
    } finally {
      setIsSharing(false);
    }
  }, [currentText, settings, isMobile]);

  const handleCopy = useCallback(async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success('Link copied!');
    setTimeout(() => setCopied(false), 2000);
  }, [shareUrl]);

  if (!hasContent) return null;

  return (
    <div className="flex items-center gap-1">
      {/* Export */}
      <Button
        variant="outline"
        size="sm"
        onClick={handleExportTxt}
        className={cn("gap-1.5", isMobile ? "h-8 px-2" : "h-9 px-3")}
        title="Export as text file"
      >
        <Download className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
        {!isMobile && <span className="text-xs">Export</span>}
      </Button>

      {/* Share */}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn("gap-1.5", isMobile ? "h-8 px-2" : "h-9 px-3")}
            title="Share this reading"
          >
            <Share2 className={isMobile ? "w-3.5 h-3.5" : "w-4 h-4"} />
            {!isMobile && <span className="text-xs">Share</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-4" align="end">
          <div className="space-y-3">
            <div>
              <h4 className="font-semibold text-sm mb-1">Share this reading</h4>
              <p className="text-xs text-muted-foreground">
                Create a unique link with your text and reading settings preserved.
              </p>
            </div>
            
            {shareUrl ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
                  <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <span className="text-xs truncate flex-1">{shareUrl}</span>
                </div>
                <Button size="sm" onClick={handleCopy} className="w-full gap-1.5">
                  {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                  {copied ? 'Copied!' : 'Copy Link'}
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                onClick={handleShare}
                disabled={isSharing}
                className="w-full gap-1.5"
              >
                {isSharing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                {isSharing ? 'Creating link...' : 'Generate Share Link'}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
