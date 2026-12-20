import { promptSignIn } from '@/lib/requireAuth';
import { useState, useRef, useCallback, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface FileUploadProps {
  onTextExtracted: (text: string, fileName: string) => void;
  /** Shows the problem beside the form instead of a passing toast. */
  onError?: (message: string | null) => void;
  /** Renders custom content inside the drop zone; `open` shows the file picker. */
  children?: (api: { open: () => void; isLoading: boolean; isDragging: boolean }) => ReactNode;
}

const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');

export function FileUpload({ onTextExtracted, onError, children }: FileUploadProps) {
  const fail = (message: string) => { if (onError) onError(message); else toast.error(message); };
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  const processFile = async (file: File) => {
    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      fail('That file is too large. The maximum size is 10 MB.');
      return;
    }

    // Check file type
    const allowedExtensions = ['.pdf', '.docx', '.txt', '.epub'];
    const isAllowedType = allowedExtensions.some(ext => file.name.toLowerCase().endsWith(ext));
    
    if (!isAllowedType) {
      fail('That file type is not supported. Choose a PDF, Word (.docx), EPUB or text file.');
      return;
    }

    setIsLoading(true);
    onError?.(null);
    
    try {
      // Convert file to base64
      const arrayBuffer = await file.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );

      const { data, error } = await supabase.functions.invoke('parse-document', {
        body: {
          fileData: base64,
          fileName: file.name,
          fileType: file.type,
        },
      });

      if (error) throw error;

      if (data?.requiresAuth) {
        toast.info('Scanned PDFs need AI text recognition. Create a free account to use it.');
        promptSignIn('AI text recognition for scanned PDFs');
        return;
      }
      
      if (data?.text) {
        onTextExtracted(data.text, data.fileName || file.name);
      } else {
        throw new Error('No text extracted');
      }
    } catch (error: any) {
      console.error('File upload error:', error);
      fail(`Could not open ${file.name}. Your text is unchanged. Try another file or paste the text.`);
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (!hasFiles(e)) return;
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
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    if (!hasFiles(e)) return;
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
      className={children ? "min-h-full" : cn(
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
        aria-label="Choose a file to read"
        tabIndex={-1}
      />
      {children ? children({ open: () => fileInputRef.current?.click(), isLoading, isDragging }) : <Button
        variant="outline"
        size="sm"
        onClick={() => fileInputRef.current?.click()}
        disabled={isLoading}
        className={cn(
          "w-full h-8 text-xs",
          isDragging && "pointer-events-none"
        )}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
            Processing...
          </>
        ) : isDragging ? (
          <>
            <Upload className="w-3 h-3 mr-1.5" />
            Drop file here
          </>
        ) : (
          <>
            <Upload className="w-3 h-3 mr-1.5" />
            Upload or Drop PDF/DOCX/EPUB
          </>
        )}
      </Button>}
    </div>
  );
}
