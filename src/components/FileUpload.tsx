import { promptSignIn } from '@/lib/requireAuth';
import { useState, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { readFunctionError } from '@/lib/functionError';
import { looksScanned } from '@/lib/pdfLayout';
import { readPdfText } from '@/lib/pdfText';

export interface ImportInfo {
  /** The text came from AI text recognition of a scan and may contain mistakes. */
  recognised?: boolean;
}

interface FileUploadProps {
  onTextExtracted: (text: string, fileName: string, info?: ImportInfo) => void;
}

const UNREADABLE = 'This file could not be read. Try again, or copy the text and paste it instead.';

export function FileUpload({ onTextExtracted }: FileUploadProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Each import gets a number; cancelling or starting another makes older ones stale.
  const runRef = useRef(0);

  const cancel = () => {
    runRef.current++;
    setIsLoading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    toast.info('Import cancelled. Your text is unchanged.');
    buttonRef.current?.focus();
  };

  const readOnServer = async (file: File, data: ArrayBuffer, recognise: boolean) => {
    const base64 = btoa(
      new Uint8Array(data).reduce((acc, byte) => acc + String.fromCharCode(byte), '')
    );
    const { data: reply, error } = await supabase.functions.invoke('parse-document', {
      body: { fileData: base64, fileName: file.name, fileType: file.type, recognise },
    });
    if (error) {
      const { status, message } = await readFunctionError(error);
      if (status === 429) throw new Error('Too many files were opened in a short time. Please wait a minute and try again.');
      if (status === 413) throw new Error('File too large. Maximum size is 10MB.');
      throw new Error(recognise
        ? 'Text recognition did not work for this file. Try a smaller or clearer scan, or paste the text instead.'
        : (status && status < 500 && message) || UNREADABLE);
    }
    return reply as { text?: string; fileName?: string; requiresAuth?: boolean; recognised?: boolean; unreadable?: boolean } | null;
  };

  const askForAccount = () => {
    toast.info('This PDF is a scan with no selectable text. Reading it needs AI text recognition, which requires a free account.');
    promptSignIn('AI text recognition for scanned PDFs');
  };

  const processFile = async (file: File) => {
    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File too large. Maximum size is 10MB.');
      return;
    }

    // Check file type
    const name = file.name.toLowerCase();
    const allowedExtensions = ['.pdf', '.docx', '.txt', '.epub'];
    if (!allowedExtensions.some(ext => name.endsWith(ext))) {
      toast.error('Please upload a PDF, Word (.docx), EPUB, or text file.');
      return;
    }

    const run = ++runRef.current;
    const stale = () => runRef.current !== run;
    setIsLoading(true);

    try {
      const data = await file.arrayBuffer();
      let text = '';
      let recognised = false;

      if (name.endsWith('.txt')) {
        // Plain text is read on this device and never uploaded.
        text = new TextDecoder().decode(data);
      } else if (name.endsWith('.pdf')) {
        // Selectable PDFs are read on this device; only scans need the server.
        let local = '';
        try {
          local = await readPdfText(data.slice(0), stale);
        } catch (err) {
          // Never fall back to uploading: a PDF that cannot be opened here is not known to be a scan.
          console.error('PDF could not be read on this device:', (err as Error)?.name);
          if (stale()) return;
          throw new Error('This PDF could not be opened. It may be damaged or password-protected, or the PDF reader could not load. Try again, or paste the text instead.');
        }
        if (stale()) return;
        if (!looksScanned(local)) {
          text = local;
        } else {
          const { data: auth } = await supabase.auth.getSession();
          if (stale()) return;
          if (!auth.session) { askForAccount(); return; }
          const reply = await readOnServer(file, data, true);
          if (stale()) return;
          if (reply?.requiresAuth) { askForAccount(); return; }
          if (!reply?.text || reply.unreadable) {
            throw new Error('No text could be recognised in this scan. Try a clearer copy, or paste the text instead.');
          }
          text = reply.text;
          recognised = true;
        }
      } else {
        const reply = await readOnServer(file, data, false);
        if (stale()) return;
        if (!reply?.text || reply.unreadable) throw new Error(UNREADABLE);
        text = reply.text;
      }

      if (!text.trim()) throw new Error('This file has no text in it.');
      // Announced first, so the reader's own notice (with Undo) stays on top.
      if (!recognised) toast.success(`Loaded: ${file.name}`);
      onTextExtracted(text, file.name, { recognised });
    } catch (error: any) {
      if (stale()) return;
      console.error('File upload error:', error?.name);
      toast.error(error instanceof Error && error.message && !/non-2xx|Failed to (fetch|send)/i.test(error.message) ? error.message : UNREADABLE);
    } finally {
      if (!stale()) {
        setIsLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === dropZoneRef.current && !dropZoneRef.current?.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  }, [onTextExtracted]);

  return (
    <div
      ref={dropZoneRef}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className={cn(
        "relative rounded-md border-2 border-dashed transition-colors",
        isDragging 
          ? "border-primary bg-primary/5" 
          : "border-transparent hover:border-muted-foreground/30"
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.epub"
        onChange={handleFileSelect}
        className="hidden"
        id="file-upload"
      />
      <Button
        id="upload-button"
        ref={buttonRef}
        variant="outline"
        size="sm"
        onClick={() => fileInputRef.current?.click()}
        disabled={isLoading}
        className={cn(
          "w-full min-h-11 text-xs",
          isDragging && "pointer-events-none"
        )}
      >
        {isLoading ? (
          <>
            <Loader2 aria-hidden="true" className="w-3 h-3 mr-1.5 animate-spin" />
            Reading file…
          </>
        ) : isDragging ? (
          <>
            <Upload aria-hidden="true" className="w-3 h-3 mr-1.5" />
            Drop file here
          </>
        ) : (
          <>
            <Upload aria-hidden="true" className="w-3 h-3 mr-1.5" />
            Upload or Drop PDF/DOCX/EPUB
          </>
        )}
      </Button>
      {isLoading && (
        <Button variant="ghost" size="sm" onClick={cancel} className="w-full min-h-11 mt-1 text-xs">
          Cancel
        </Button>
      )}
    </div>
  );
}
