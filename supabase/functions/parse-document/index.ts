import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = [
  'text/plain',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];
const ALLOWED_EXTENSIONS = ['.txt', '.pdf', '.docx'];

// Rate limiting
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

function getClientIP(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
         req.headers.get('x-real-ip') || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = rateLimitMap.get(ip);
  
  if (!record || now > record.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  
  if (record.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  
  record.count++;
  return true;
}

// ZIP utilities for DOCX
function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
}

interface ZipEntry {
  fileName: string;
  compressedSize: number;
  compressionMethod: number;
  dataOffset: number;
}

function parseZipEntries(bytes: Uint8Array): ZipEntry[] {
  const entries: ZipEntry[] = [];
  let offset = 0;
  
  while (offset < bytes.length - 30) {
    if (bytes[offset] === 0x50 && bytes[offset + 1] === 0x4B && 
        bytes[offset + 2] === 0x03 && bytes[offset + 3] === 0x04) {
      
      const compressionMethod = readUint16LE(bytes, offset + 8);
      const compressedSize = readUint32LE(bytes, offset + 18);
      const fileNameLength = readUint16LE(bytes, offset + 26);
      const extraFieldLength = readUint16LE(bytes, offset + 28);
      
      const fileNameBytes = bytes.slice(offset + 30, offset + 30 + fileNameLength);
      const fileName = new TextDecoder().decode(fileNameBytes);
      const dataOffset = offset + 30 + fileNameLength + extraFieldLength;
      
      entries.push({ fileName, compressedSize, compressionMethod, dataOffset });
      offset = dataOffset + compressedSize;
    } else {
      offset++;
    }
  }
  
  return entries;
}

async function decompressDeflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  
  const buffer = new ArrayBuffer(data.length);
  new Uint8Array(buffer).set(data);
  await writer.write(buffer);
  await writer.close();
  
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  
  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const chunk of chunks) {
    result.set(chunk, pos);
    pos += chunk.length;
  }
  return result;
}

async function extractDocxText(arrayBuffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(arrayBuffer);
  
  // Verify ZIP signature
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
    throw new Error('Invalid DOCX format');
  }

  const entries = parseZipEntries(bytes);
  const docEntry = entries.find(e => e.fileName === 'word/document.xml');
  
  if (!docEntry) {
    throw new Error('No document.xml found');
  }
  
  const compressed = bytes.slice(docEntry.dataOffset, docEntry.dataOffset + docEntry.compressedSize);
  let xml: string;
  
  if (docEntry.compressionMethod === 0) {
    xml = new TextDecoder().decode(compressed);
  } else if (docEntry.compressionMethod === 8) {
    const decompressed = await decompressDeflate(compressed);
    xml = new TextDecoder().decode(decompressed);
  } else {
    throw new Error('Unsupported compression');
  }
  
  // Extract text from paragraphs
  const paragraphs: string[] = [];
  const paraBlocks = xml.split('</w:p>');
  
  for (const block of paraBlocks) {
    const texts = block.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
    const paraText = texts.map(t => t.replace(/<[^>]+>/g, '')).join('');
    if (paraText.trim()) {
      paragraphs.push(paraText);
    }
  }
  
  return paragraphs.join('\n\n');
}

function extractPdfText(bytes: Uint8Array): string {
  const content = new TextDecoder('latin1').decode(bytes);
  const parts: string[] = [];
  
  // Extract Tj strings
  const tjMatches = content.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)\s*Tj/g) || [];
  for (const m of tjMatches) {
    const text = m.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)/)?.[1] || '';
    if (text) parts.push(decodePdfStr(text));
  }
  
  // Extract TJ arrays
  const tjArrays = content.match(/\[((?:\([^)]*\)|[^\]])*)\]\s*TJ/gi) || [];
  for (const arr of tjArrays) {
    const inner = arr.match(/\[((?:\([^)]*\)|[^\]])*)\]/)?.[1] || '';
    const strings = inner.match(/\(([^)]*)\)/g) || [];
    parts.push(strings.map(s => decodePdfStr(s.slice(1, -1))).join(''));
  }
  
  // Deduplicate and filter
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of parts) {
    const cleaned = p.trim();
    if (cleaned && !seen.has(cleaned) && /[a-zA-Z]{2,}/.test(cleaned)) {
      seen.add(cleaned);
      unique.push(cleaned);
    }
  }
  
  return unique.join(' ').replace(/\s+/g, ' ').trim();
}

function decodePdfStr(s: string): string {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const clientIP = getClientIP(req);
  
  try {
    if (!checkRateLimit(clientIP)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return new Response(JSON.stringify({ error: 'No file provided' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (file.size > MAX_FILE_SIZE) {
      return new Response(JSON.stringify({ error: 'File too large (max 10MB)' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_TYPES.includes(file.type) && !ALLOWED_EXTENSIONS.includes(ext)) {
      return new Response(JSON.stringify({ error: 'Unsupported file type' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Processing: ${file.name}, size: ${file.size}`);
    let text = '';

    if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
      text = await file.text();
    } 
    else if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      text = extractPdfText(bytes);
      
      if (text.length < 50) {
        text = "Could not extract text from this PDF. It may be image-based or use custom encoding. Please copy the text manually or try a different format.";
      }
    }
    else if (file.type.includes('wordprocessingml') || file.name.endsWith('.docx')) {
      try {
        text = await extractDocxText(await file.arrayBuffer());
        if (text.length < 10) {
          text = "Could not extract text from this document. Please save as .txt or copy the text manually.";
        }
      } catch (e) {
        console.error('DOCX error:', e);
        text = "Could not extract text from this document. Please save as .txt or copy the text manually.";
      }
    }

    console.log(`Extracted ${text.length} chars from ${file.name}`);
    
    return new Response(JSON.stringify({ text, fileName: file.name }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ error: 'Failed to process file' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
