import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface FileUploadProps {
  onTextExtracted: (text: string, fileName: string) => void;
}

export function FileUpload({ onTextExtracted }: FileUploadProps) {
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File too large. Maximum size is 10MB.');
      return;
    }

    // Check file type
    const allowedExtensions = ['.pdf', '.docx', '.txt'];
    const isAllowedType = allowedExtensions.some(ext => file.name.toLowerCase().endsWith(ext));
    
    if (!isAllowedType) {
      toast.error('Please upload a PDF, Word (.docx), or text file.');
      return;
    }

    setIsLoading(true);
    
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
      
      if (data?.text) {
        onTextExtracted(data.text, data.fileName || file.name);
        toast.success(`Loaded: ${file.name}`);
      } else {
        throw new Error('No text extracted');
      }
    } catch (error: any) {
      console.error('File upload error:', error);
      toast.error(error.message || 'Failed to extract text from file.');
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt"
        onChange={handleFileSelect}
        className="hidden"
        id="file-upload"
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() => fileInputRef.current?.click()}
        disabled={isLoading}
        className="w-full h-8 text-xs"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
            Processing...
          </>
        ) : (
          <>
            <Upload className="w-3 h-3 mr-1.5" />
            Upload PDF/DOCX
          </>
        )}
      </Button>
    </div>
  );
}
