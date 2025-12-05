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

// Rate limiting configuration
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

// Abuse detection configuration
const SUSPICIOUS_USER_AGENTS = [
  /^$/,
  /curl/i, /wget/i, /python/i, /httpie/i, /postman/i,
  /bot/i, /spider/i, /crawler/i, /scraper/i,
];
const abuseTracker = new Map<string, { timestamps: number[]; flagged: boolean }>();
const ABUSE_WINDOW_MS = 10 * 1000;
const ABUSE_THRESHOLD = 5;

function getClientIP(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
         req.headers.get('x-real-ip') || 
         'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const record = rateLimitMap.get(ip);
  
  if (!record || now > record.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, remaining: MAX_REQUESTS_PER_WINDOW - 1 };
  }
  
  if (record.count >= MAX_REQUESTS_PER_WINDOW) {
    return { allowed: false, remaining: 0 };
  }
  
  record.count++;
  return { allowed: true, remaining: MAX_REQUESTS_PER_WINDOW - record.count };
}

function detectAbuse(ip: string, userAgent: string): { isAbusive: boolean; reason?: string } {
  const now = Date.now();
  
  if (SUSPICIOUS_USER_AGENTS.some(pattern => pattern.test(userAgent || ''))) {
    console.warn(`[ABUSE] Suspicious user-agent from ${ip}: "${userAgent}"`);
    return { isAbusive: true, reason: 'suspicious_user_agent' };
  }
  
  const record = abuseTracker.get(ip) || { timestamps: [], flagged: false };
  record.timestamps = record.timestamps.filter(t => now - t < ABUSE_WINDOW_MS);
  record.timestamps.push(now);
  
  if (record.timestamps.length >= ABUSE_THRESHOLD) {
    record.flagged = true;
    console.warn(`[ABUSE] Rapid requests detected from ${ip}: ${record.timestamps.length} in ${ABUSE_WINDOW_MS}ms`);
    abuseTracker.set(ip, record);
    return { isAbusive: true, reason: 'rapid_requests' };
  }
  
  abuseTracker.set(ip, record);
  return { isAbusive: false };
}

function logRequest(ip: string, status: number, userAgent: string, fileName: string, fileSize: number, duration: number) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    function: 'parse-document',
    ip,
    status,
    userAgent: userAgent?.substring(0, 100),
    fileName: fileName?.substring(0, 100),
    fileSize,
    durationMs: duration,
  };
  console.log(`[REQUEST] ${JSON.stringify(logEntry)}`);
}

// ZIP parsing utilities for DOCX
function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24);
}

interface ZipEntry {
  fileName: string;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  dataOffset: number;
}

function parseZipEntries(bytes: Uint8Array): ZipEntry[] {
  const entries: ZipEntry[] = [];
  let offset = 0;
  
  while (offset < bytes.length - 4) {
    // Look for local file header signature (0x04034b50)
    if (bytes[offset] === 0x50 && bytes[offset + 1] === 0x4B && 
        bytes[offset + 2] === 0x03 && bytes[offset + 3] === 0x04) {
      
      const compressionMethod = readUint16LE(bytes, offset + 8);
      const compressedSize = readUint32LE(bytes, offset + 18);
      const uncompressedSize = readUint32LE(bytes, offset + 22);
      const fileNameLength = readUint16LE(bytes, offset + 26);
      const extraFieldLength = readUint16LE(bytes, offset + 28);
      
      const fileNameBytes = bytes.slice(offset + 30, offset + 30 + fileNameLength);
      const fileName = new TextDecoder().decode(fileNameBytes);
      
      const dataOffset = offset + 30 + fileNameLength + extraFieldLength;
      
      entries.push({
        fileName,
        compressedSize,
        uncompressedSize,
        compressionMethod,
        dataOffset
      });
      
      offset = dataOffset + compressedSize;
    } else {
      offset++;
    }
  }
  
  return entries;
}

async function decompressDeflate(compressedData: Uint8Array): Promise<Uint8Array> {
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const reader = ds.readable.getReader();
    
    // Create a new ArrayBuffer copy to satisfy type requirements
    const buffer = new ArrayBuffer(compressedData.length);
    new Uint8Array(buffer).set(compressedData);
    await writer.write(buffer);
    await writer.close();
    
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    
    const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
    const result = new Uint8Array(totalLength);
    let pos = 0;
    for (const chunk of chunks) {
      result.set(chunk, pos);
      pos += chunk.length;
    }
    
    return result;
  } catch (e) {
    console.error('Decompression error:', e);
    throw e;
  }
}

async function extractDocxText(arrayBuffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(arrayBuffer);
  
  // Check for ZIP signature
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
    throw new Error('Invalid DOCX file format - not a ZIP archive');
  }

  const entries = parseZipEntries(bytes);
  console.log(`Found ${entries.length} entries in DOCX`);
  
  // Find document.xml
  const documentEntry = entries.find(e => 
    e.fileName === 'word/document.xml' || 
    e.fileName.endsWith('/document.xml')
  );
  
  if (!documentEntry) {
    console.log('Available files:', entries.map(e => e.fileName).join(', '));
    throw new Error('Could not find document.xml in DOCX');
  }
  
  console.log(`Found document.xml: compression=${documentEntry.compressionMethod}, size=${documentEntry.compressedSize}/${documentEntry.uncompressedSize}`);
  
  let xmlContent: string;
  const compressedData = bytes.slice(
    documentEntry.dataOffset, 
    documentEntry.dataOffset + documentEntry.compressedSize
  );
  
  if (documentEntry.compressionMethod === 0) {
    // Stored (no compression)
    xmlContent = new TextDecoder().decode(compressedData);
  } else if (documentEntry.compressionMethod === 8) {
    // Deflate compression
    try {
      const decompressed = await decompressDeflate(compressedData);
      xmlContent = new TextDecoder().decode(decompressed);
    } catch (e) {
      console.error('Failed to decompress:', e);
      // Fallback: try to extract text directly from raw bytes
      xmlContent = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
  } else {
    throw new Error(`Unsupported compression method: ${documentEntry.compressionMethod}`);
  }
  
  // Extract text from XML
  const textParts: string[] = [];
  
  // Match <w:t> tags (Word text elements)
  const textMatches = xmlContent.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
  for (const match of textMatches) {
    const text = match.replace(/<[^>]+>/g, '');
    if (text) {
      textParts.push(text);
    }
  }
  
  // Also check for paragraph breaks to add line breaks
  let result = '';
  const paragraphs = xmlContent.split(/<\/w:p>/);
  
  for (const para of paragraphs) {
    const paraTexts = para.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
    const paraText = paraTexts
      .map(t => t.replace(/<[^>]+>/g, ''))
      .join('');
    
    if (paraText.trim()) {
      result += paraText + '\n\n';
    }
  }
  
  return result.trim() || textParts.join(' ');
}

// PDF text extraction with better handling
function extractPdfText(bytes: Uint8Array): string {
  const content = new TextDecoder('latin1').decode(bytes);
  const extractedParts: string[] = [];
  
  // Method 1: Extract text from Tj and TJ operators
  const tjMatches = content.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)\s*Tj/g) || [];
  for (const match of tjMatches) {
    const textMatch = match.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)/);
    if (textMatch) {
      const text = decodePdfString(textMatch[1]);
      if (text.length > 0) {
        extractedParts.push(text);
      }
    }
  }
  
  // Method 2: Extract from TJ arrays
  const tjArrayMatches = content.match(/\[((?:\([^)]*\)|[^\]])*)\]\s*TJ/gi) || [];
  for (const match of tjArrayMatches) {
    const innerMatch = match.match(/\[((?:\([^)]*\)|[^\]])*)\]/);
    if (innerMatch) {
      const stringMatches = innerMatch[1].match(/\(([^)]*)\)/g) || [];
      const texts = stringMatches.map(s => decodePdfString(s.slice(1, -1)));
      const combined = texts.join('');
      if (combined.length > 0) {
        extractedParts.push(combined);
      }
    }
  }
  
  // Method 3: Look for BT...ET text blocks
  const btBlocks = content.match(/BT[\s\S]*?ET/g) || [];
  for (const block of btBlocks) {
    // Extract all text operators within the block
    const operators = block.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)\s*T[jJ]/g) || [];
    for (const op of operators) {
      const textMatch = op.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)/);
      if (textMatch) {
        const text = decodePdfString(textMatch[1]);
        if (text.length > 0 && !extractedParts.includes(text)) {
          extractedParts.push(text);
        }
      }
    }
  }
  
  // Method 4: Try to extract from content streams
  const streamMatches = content.match(/stream\r?\n([\s\S]*?)\r?\nendstream/g) || [];
  for (const stream of streamMatches) {
    // Look for readable ASCII text patterns in streams
    const readableText = stream.match(/\(([A-Za-z][A-Za-z0-9 .,!?;:'"()-]{2,})\)/g) || [];
    for (const match of readableText) {
      const text = decodePdfString(match.slice(1, -1));
      if (text.length > 2 && !extractedParts.includes(text)) {
        extractedParts.push(text);
      }
    }
  }
  
  // Clean and deduplicate
  const seen = new Set<string>();
  const uniqueParts: string[] = [];
  
  for (const part of extractedParts) {
    const cleaned = part.trim();
    if (cleaned.length > 0 && !seen.has(cleaned)) {
      // Filter out obvious non-text
      if (/[a-zA-Z]{2,}/.test(cleaned)) {
        seen.add(cleaned);
        uniqueParts.push(cleaned);
      }
    }
  }
  
  // Join with spaces, trying to preserve some structure
  let result = uniqueParts.join(' ');
  
  // Clean up multiple spaces
  result = result.replace(/\s+/g, ' ').trim();
  
  return result;
}

function decodePdfString(str: string): string {
  return str
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\(\d{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
}

serve(async (req) => {
  const startTime = Date.now();
  const clientIP = getClientIP(req);
  const userAgent = req.headers.get('user-agent') || '';
  
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Abuse detection check
    const abuseCheck = detectAbuse(clientIP, userAgent);
    if (abuseCheck.isAbusive) {
      logRequest(clientIP, 403, userAgent, 'blocked', 0, Date.now() - startTime);
      return new Response(JSON.stringify({ error: 'Request blocked due to suspicious activity.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    // Rate limiting check
    const rateLimit = checkRateLimit(clientIP);
    
    if (!rateLimit.allowed) {
      logRequest(clientIP, 429, userAgent, 'rate_limited', 0, Date.now() - startTime);
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }), {
        status: 429,
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json',
          'X-RateLimit-Remaining': '0',
          'Retry-After': '60'
        },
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

    // Server-side file size validation
    if (file.size > MAX_FILE_SIZE) {
      return new Response(JSON.stringify({ error: `File size exceeds maximum limit of ${MAX_FILE_SIZE / (1024 * 1024)}MB` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // File type validation
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
    const isAllowedType = ALLOWED_TYPES.includes(file.type) || ALLOWED_EXTENSIONS.includes(fileExtension);
    
    if (!isAllowedType) {
      return new Response(JSON.stringify({ error: `Unsupported file type. Allowed types: PDF, DOCX, TXT` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Processing file: ${file.name}, type: ${file.type}, size: ${file.size}`);

    const fileType = file.type;
    let text = '';

    // Handle text files directly
    if (fileType === 'text/plain' || file.name.endsWith('.txt')) {
      text = await file.text();
    } 
    // For PDF files
    else if (fileType === 'application/pdf' || file.name.endsWith('.pdf')) {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      
      text = extractPdfText(bytes);
      
      if (text.length < 50) {
        console.log('PDF extraction yielded minimal text, returning fallback message');
        text = "Could not extract readable text from this PDF. The PDF may be:\n\n" +
               "• Image-based (scanned document)\n" +
               "• Password protected\n" +
               "• Using custom fonts/encoding\n\n" +
               "Please try:\n" +
               "1. Copy and paste the text manually\n" +
               "2. Use a PDF to text converter tool\n" +
               "3. Upload a different format (TXT or DOCX)";
      }
    }
    // For Word documents (DOCX)
    else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || file.name.endsWith('.docx')) {
      const arrayBuffer = await file.arrayBuffer();
      
      try {
        text = await extractDocxText(arrayBuffer);
        
        if (text.length < 20) {
          throw new Error('Minimal text extracted from DOCX');
        }
        
        console.log(`Successfully extracted ${text.length} characters from DOCX`);
      } catch (e) {
        console.error('DOCX extraction error:', e);
        text = "Could not extract text from this Word document.\n\n" +
               "This may happen if the document:\n" +
               "• Contains mostly images\n" +
               "• Uses an unsupported format\n" +
               "• Is password protected\n\n" +
               "Please try:\n" +
               "1. Save the document as .txt format\n" +
               "2. Copy and paste the text manually";
      }
    }
    else {
      return new Response(JSON.stringify({ error: `Unsupported file type: ${fileType}. Please upload a PDF, DOCX, or TXT file.` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    logRequest(clientIP, 200, userAgent, file.name, file.size, Date.now() - startTime);

    return new Response(JSON.stringify({ text, fileName: file.name }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error parsing document:', error);
    logRequest(clientIP, 500, userAgent, 'error', 0, Date.now() - startTime);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
