import { requireAuth } from "@/lib/requireAuth";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Download, Share2, Link2, Check, Loader2, FileText, FileDown, Eye, Type, Palette, Highlighter, MessageSquare } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { ReadingSettings } from '@/types/reading';

import type { Annotation, SessionHighlight } from '@/types/reading';

interface ExportShareProps {
  currentText: string;
  settings: ReadingSettings;
  hasContent: boolean;
  isMobile?: boolean;
  annotations?: Annotation[];
  highlights?: SessionHighlight[];
}

type ExportFormat = 'txt' | 'pdf' | 'docx' | 'epub';

export function ExportShare({
  currentText,
  settings,
  hasContent,
  isMobile = false,
  annotations = [],
  highlights = [],
}: ExportShareProps) {
  const queryClient = useQueryClient();
  const [isSharing, setIsSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Share content toggles
  const [includeHighlights, setIncludeHighlights] = useState(true);
  const [includeAnnotations, setIncludeAnnotations] = useState(true);
  const [includeSettings, setIncludeSettings] = useState(true);

  const buildExportText = useCallback(
    (format: 'plain' | 'rich') => {
      let output = currentText;

      if (includeHighlights && highlights.length > 0) {
        output += '\n\n--- Highlights ---\n';
        highlights.forEach((h) => {
          output += `• ${h.text}\n`;
        });
      }

      if (includeAnnotations && annotations.length > 0) {
        output += '\n\n--- Annotations ---\n';
        annotations.forEach((a) => {
          output += `• "${a.highlightedText}" — ${a.note}\n`;
        });
      }

      return output;
    },
    [currentText, highlights, annotations, includeHighlights, includeAnnotations]
  );

  const handleExport = useCallback(
    (format: ExportFormat) => {
      if (!currentText) return;
      const text = buildExportText('plain');

      if (format === 'txt') {
        downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'clarity-reader-export.txt');
      } else if (format === 'pdf') {
        // Generate a simple PDF using a minimal approach
        const pdfContent = generateSimplePdf(text);
        downloadBlob(new Blob([pdfContent.buffer as ArrayBuffer], { type: 'application/pdf' }), 'clarity-reader-export.pdf');
      } else if (format === 'docx') {
        const docxContent = generateSimpleDocx(text);
        downloadBlob(docxContent, 'clarity-reader-export.docx');
      } else if (format === 'epub') {
        const epubContent = generateSimpleEpub(text);
        downloadBlob(epubContent, 'clarity-reader-export.epub');
      }

      toast.success(`Exported as ${format.toUpperCase()}`);
    },
    [currentText, buildExportText]
  );

  const handleShare = useCallback(async () => {
    if (!currentText || !(await requireAuth('sharing readings'))) return;
    setIsSharing(true);
    try {
      const shareData = {
        text: currentText.substring(0, 50000),
        title: currentText.substring(0, 60).split('\n')[0] || 'Shared Reading',
        settings: {} as Record<string, unknown>,
      };

      if (includeSettings) {
        shareData.settings = settings as any;
      }

      if (includeHighlights && highlights.length > 0) {
        shareData.settings = { ...shareData.settings, highlights };
      }

      if (includeAnnotations && annotations.length > 0) {
        shareData.settings = { ...shareData.settings, annotations };
      }

      const { data, error } = await supabase
        .from('shared_readings')
        .insert(shareData as any)
        .select('id')
        .single();

      if (error) throw error;

      queryClient.invalidateQueries({ queryKey: ['my-shared-links'] });
      const url = `${window.location.origin}/shared/${data.id}`;
      setShareUrl(url);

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
  }, [currentText, settings, isMobile, includeHighlights, includeAnnotations, includeSettings, highlights, annotations]);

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
      {/* Export with format picker */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label="Export"
            variant="outline"
            size="sm"
            className={cn('gap-1.5', isMobile ? 'h-8 px-2' : 'h-9 px-3')}
            title="Export text"
          >
            <Download aria-hidden="true" className={isMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            {!isMobile && <span className="text-xs">Export</span>}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => handleExport('txt')} className="gap-2 text-xs">
            <FileText className="w-3.5 h-3.5" /> Plain Text (.txt)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleExport('pdf')} className="gap-2 text-xs">
            <FileDown className="w-3.5 h-3.5" /> PDF (.pdf)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleExport('docx')} className="gap-2 text-xs">
            <FileDown className="w-3.5 h-3.5" /> Word (.docx)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleExport('epub')} className="gap-2 text-xs">
            <FileDown className="w-3.5 h-3.5" /> EPUB (.epub)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Share / Send to friend */}
      <Popover>
        <PopoverTrigger asChild>
          <Button aria-label="Share"
            variant="outline"
            size="sm"
            className={cn('gap-1.5', isMobile ? 'h-8 px-2' : 'h-9 px-3')}
            title="Send to a friend"
          >
            <Share2 className={isMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            {!isMobile && <span className="text-xs">Share</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-4" align="end">
          <div className="space-y-3">
            <div>
              <h4 className="font-semibold text-sm mb-1">Send to a friend</h4>
              <p className="text-xs text-muted-foreground">
                Generate a unique link with your reading and chosen extras.
              </p>
            </div>

            {/* Content toggles */}
            <div className="space-y-2 border rounded-lg p-3 bg-muted/30">
              <p className="text-xs font-medium text-muted-foreground mb-1.5">Include in link:</p>
              <label className="flex items-center gap-2 text-xs cursor-pointer min-h-6">
                <Checkbox
                  checked={includeSettings}
                  onCheckedChange={(v) => setIncludeSettings(!!v)}
                />
                Reading settings (font, spacing, theme)
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer min-h-6">
                <Checkbox
                  checked={includeHighlights}
                  onCheckedChange={(v) => setIncludeHighlights(!!v)}
                />
                Highlights ({highlights.length})
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer min-h-6">
                <Checkbox
                  checked={includeAnnotations}
                  onCheckedChange={(v) => setIncludeAnnotations(!!v)}
                />
                Annotations &amp; translations ({annotations.length})
              </label>
            </div>

            {/* Preview panel */}
            <div className="border rounded-lg bg-muted/20 overflow-hidden">
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-muted/40 border-b">
                <Eye className="w-3 h-3 text-muted-foreground" />
                <span className="text-[11px] font-medium text-muted-foreground">Link preview</span>
              </div>
              <div className="px-3 py-2 space-y-1.5 max-h-[140px] overflow-y-auto">
                {/* Text preview */}
                <div className="flex items-start gap-2">
                  <FileText className="w-3 h-3 text-muted-foreground mt-0.5 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium truncate">
                      {currentText.substring(0, 60).split('\n')[0] || 'Untitled'}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {currentText.split(/\s+/).length.toLocaleString()} words
                    </p>
                  </div>
                </div>

                {/* Settings preview */}
                {includeSettings && (
                  <div className="flex items-center gap-2">
                    <Palette className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                    <p className="text-[10px] text-muted-foreground">
                      {settings.fontFamily} · {settings.fontSize}px · {settings.theme} theme · {settings.lineHeight} line height
                    </p>
                  </div>
                )}

                {/* Highlights preview */}
                {includeHighlights && highlights.length > 0 && (
                  <div className="flex items-start gap-2">
                    <Highlighter className="w-3 h-3 text-amber-500 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground">
                        {highlights.length} highlight{highlights.length !== 1 ? 's' : ''}
                      </p>
                      {highlights.slice(0, 2).map((h, i) => (
                        <p key={i} className="text-[10px] text-muted-foreground/70 truncate italic">
                          "{h.text.substring(0, 40)}{h.text.length > 40 ? '…' : ''}"
                        </p>
                      ))}
                      {highlights.length > 2 && (
                        <p className="text-[10px] text-muted-foreground/50">+{highlights.length - 2} more</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Annotations preview */}
                {includeAnnotations && annotations.length > 0 && (
                  <div className="flex items-start gap-2">
                    <MessageSquare className="w-3 h-3 text-blue-500 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground">
                        {annotations.length} annotation{annotations.length !== 1 ? 's' : ''}
                      </p>
                      {annotations.slice(0, 2).map((a, i) => (
                        <p key={i} className="text-[10px] text-muted-foreground/70 truncate italic">
                          "{a.highlightedText?.substring(0, 30)}{(a.highlightedText?.length ?? 0) > 30 ? '…' : ''}"
                        </p>
                      ))}
                      {annotations.length > 2 && (
                        <p className="text-[10px] text-muted-foreground/50">+{annotations.length - 2} more</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Nothing selected warning */}
                {!includeSettings && (!includeHighlights || highlights.length === 0) && (!includeAnnotations || annotations.length === 0) && (
                  <p className="text-[10px] text-muted-foreground italic">Only the reading text will be shared.</p>
                )}
              </div>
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
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShareUrl(null)}
                  className="w-full text-xs text-muted-foreground"
                >
                  Generate a new link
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

// --- Helpers ---

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function generateSimplePdf(text: string): Uint8Array {
  // Minimal valid PDF with text content
  const lines = text.split('\n');
  const pageHeight = 792;
  const pageWidth = 612;
  const margin = 72;
  const lineHeight = 14;
  const maxLinesPerPage = Math.floor((pageHeight - 2 * margin) / lineHeight);

  // Escape special PDF chars
  const escPdf = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  // Split into pages
  const pages: string[][] = [];
  let currentPage: string[] = [];
  for (const line of lines) {
    // Wrap long lines (~80 chars)
    const wrapped = wrapLine(line, 80);
    for (const w of wrapped) {
      currentPage.push(w);
      if (currentPage.length >= maxLinesPerPage) {
        pages.push(currentPage);
        currentPage = [];
      }
    }
  }
  if (currentPage.length > 0) pages.push(currentPage);
  if (pages.length === 0) pages.push(['']);

  let objCount = 0;
  const offsets: number[] = [];
  let body = '';

  const addObj = (content: string) => {
    objCount++;
    offsets.push(body.length);
    body += `${objCount} 0 obj\n${content}\nendobj\n`;
    return objCount;
  };

  // 1 - Catalog
  const catalogId = addObj(`<< /Type /Catalog /Pages 2 0 R >>`);
  
  // 2 - Pages (placeholder, we'll fix)
  const pagesPlaceholder = body.length;
  addObj(`PLACEHOLDER`);

  // 3 - Font
  addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);

  // Page objects
  const pageObjIds: number[] = [];
  const contentObjIds: number[] = [];

  for (const pageLines of pages) {
    // Content stream
    let stream = `BT\n/F1 10 Tf\n`;
    let y = pageHeight - margin;
    for (const line of pageLines) {
      stream += `1 0 0 1 ${margin} ${y} Tm\n(${escPdf(line)}) Tj\n`;
      y -= lineHeight;
    }
    stream += `ET\n`;

    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    contentObjIds.push(contentId);

    const pageId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`
    );
    pageObjIds.push(pageId);
  }

  // Fix pages object
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  const pagesObj = `<< /Type /Pages /Kids [${kidsStr}] /Count ${pageObjIds.length} >>`;
  body = body.replace('PLACEHOLDER', pagesObj);

  // Recalculate offsets (since placeholder replacement may change lengths)
  // For simplicity, rebuild
  const header = '%PDF-1.4\n';
  const xrefOffset = header.length + body.length;
  let xref = `xref\n0 ${objCount + 1}\n0000000000 65535 f \n`;
  // We need actual byte offsets – approximate
  let runningOffset = header.length;
  const bodyLines = body.split('\n');
  let currentObjIdx = 0;
  const realOffsets: number[] = [];
  let accumulated = '';
  for (const bLine of bodyLines) {
    if (bLine.match(/^\d+ 0 obj$/)) {
      realOffsets.push(header.length + accumulated.length);
    }
    accumulated += bLine + '\n';
  }
  for (const off of realOffsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objCount + 1} /Root ${catalogId} 0 R >>\nstartxref\n${header.length + accumulated.length}\n%%EOF`;

  const fullPdf = header + accumulated + xref + trailer;
  return new TextEncoder().encode(fullPdf);
}

function wrapLine(line: string, maxLen: number): string[] {
  if (line.length <= maxLen) return [line];
  const result: string[] = [];
  let remaining = line;
  while (remaining.length > maxLen) {
    let breakAt = remaining.lastIndexOf(' ', maxLen);
    if (breakAt <= 0) breakAt = maxLen;
    result.push(remaining.substring(0, breakAt));
    remaining = remaining.substring(breakAt).trimStart();
  }
  if (remaining) result.push(remaining);
  return result;
}

function generateSimpleDocx(text: string): Blob {
  // Minimal DOCX (Office Open XML) - it's a ZIP with XML files
  // We'll generate a flat OPC package using a minimal approach
  const paragraphs = text.split('\n').map(
    (line) =>
      `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
  ).join('');

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>${paragraphs}</w:body></w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  // Build ZIP manually using minimal approach
  return buildZip([
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: relsXml },
    { path: 'word/document.xml', content: documentXml },
  ]);
}

function generateSimpleEpub(text: string): Blob {
  const paragraphs = text.split('\n').map((l) => `<p>${escapeXml(l)}</p>`).join('\n');

  const containerXml = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">clarity-reader-export</dc:identifier>
<dc:title>Clarity Reader Export</dc:title>
<dc:language>en</dc:language>
<meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
</metadata>
<manifest>
<item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
</manifest>
<spine><itemref idref="chapter"/></spine>
</package>`;

  const chapterXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Export</title></head>
<body>${paragraphs}</body></html>`;

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Navigation</title></head>
<body><nav epub:type="toc"><ol><li><a href="chapter.xhtml">Content</a></li></ol></nav></body></html>`;

  return buildZip([
    { path: 'mimetype', content: 'application/epub+zip' },
    { path: 'META-INF/container.xml', content: containerXml },
    { path: 'OEBPS/content.opf', content: contentOpf },
    { path: 'OEBPS/chapter.xhtml', content: chapterXhtml },
    { path: 'OEBPS/nav.xhtml', content: navXhtml },
  ]);
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Minimal ZIP builder (no compression, store only)
function buildZip(files: { path: string; content: string }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const centralDir: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const data = enc.encode(file.content);
    const pathBytes = enc.encode(file.path);
    const crc = crc32(data);

    // Local file header
    const localHeader = new Uint8Array(30 + pathBytes.length);
    const lhView = new DataView(localHeader.buffer);
    lhView.setUint32(0, 0x04034b50, true); // sig
    lhView.setUint16(4, 20, true); // version
    lhView.setUint16(6, 0, true); // flags
    lhView.setUint16(8, 0, true); // compression (store)
    lhView.setUint16(10, 0, true); // mod time
    lhView.setUint16(12, 0, true); // mod date
    lhView.setUint32(14, crc, true);
    lhView.setUint32(18, data.length, true); // compressed
    lhView.setUint32(22, data.length, true); // uncompressed
    lhView.setUint16(26, pathBytes.length, true);
    lhView.setUint16(28, 0, true); // extra length
    localHeader.set(pathBytes, 30);

    parts.push(localHeader);
    parts.push(data);

    // Central directory entry
    const cdEntry = new Uint8Array(46 + pathBytes.length);
    const cdView = new DataView(cdEntry.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint16(8, 0, true);
    cdView.setUint16(10, 0, true);
    cdView.setUint16(12, 0, true);
    cdView.setUint16(14, 0, true);
    cdView.setUint32(16, crc, true);
    cdView.setUint32(20, data.length, true);
    cdView.setUint32(24, data.length, true);
    cdView.setUint16(28, pathBytes.length, true);
    cdView.setUint16(30, 0, true);
    cdView.setUint16(32, 0, true);
    cdView.setUint16(34, 0, true);
    cdView.setUint16(36, 0, true);
    cdView.setUint32(38, 0, true);
    cdView.setUint32(42, offset, true);
    cdEntry.set(pathBytes, 46);

    centralDir.push(cdEntry);
    offset += localHeader.length + data.length;
  }

  const cdOffset = offset;
  let cdSize = 0;
  for (const cd of centralDir) {
    parts.push(cd);
    cdSize += cd.length;
  }

  // End of central directory
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, files.length, true);
  eocdView.setUint16(10, files.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, cdOffset, true);
  eocdView.setUint16(20, 0, true);
  parts.push(eocd);

  return new Blob(parts.map(p => p.buffer as ArrayBuffer), { type: 'application/octet-stream' });
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
