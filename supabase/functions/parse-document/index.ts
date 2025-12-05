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
  
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
    throw new Error('Invalid DOCX file format - not a ZIP archive');
  }

  const entries = parseZipEntries(bytes);
  console.log(`Found ${entries.length} entries in DOCX`);
  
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
    xmlContent = new TextDecoder().decode(compressedData);
  } else if (documentEntry.compressionMethod === 8) {
    try {
      const decompressed = await decompressDeflate(compressedData);
      xmlContent = new TextDecoder().decode(decompressed);
    } catch (e) {
      console.error('Failed to decompress:', e);
      xmlContent = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
  } else {
    throw new Error(`Unsupported compression method: ${documentEntry.compressionMethod}`);
  }
  
  const textParts: string[] = [];
  const textMatches = xmlContent.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
  for (const match of textMatches) {
    const text = match.replace(/<[^>]+>/g, '');
    if (text) {
      textParts.push(text);
    }
  }
  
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
  
  const btBlocks = content.match(/BT[\s\S]*?ET/g) || [];
  for (const block of btBlocks) {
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
  
  const streamMatches = content.match(/stream\r?\n([\s\S]*?)\r?\nendstream/g) || [];
  for (const stream of streamMatches) {
    const readableText = stream.match(/\(([A-Za-z][A-Za-z0-9 .,!?;:'"()-]{2,})\)/g) || [];
    for (const match of readableText) {
      const text = decodePdfString(match.slice(1, -1));
      if (text.length > 2 && !extractedParts.includes(text)) {
        extractedParts.push(text);
      }
    }
  }
  
  const seen = new Set<string>();
  const uniqueParts: string[] = [];
  
  for (const part of extractedParts) {
    const cleaned = part.trim();
    if (cleaned.length > 0 && !seen.has(cleaned)) {
      if (/[a-zA-Z]{2,}/.test(cleaned)) {
        seen.add(cleaned);
        uniqueParts.push(cleaned);
      }
    }
  }
  
  let result = uniqueParts.join(' ');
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

// OCR using Lovable AI with vision capabilities
async function extractTextWithOCR(bytes: Uint8Array, fileName: string): Promise<string> {
  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  
  if (!LOVABLE_API_KEY) {
    console.log('LOVABLE_API_KEY not available for OCR');
    return '';
  }
  
  console.log('Attempting OCR extraction using Lovable AI...');
  
  // Convert PDF bytes to base64
  const base64Data = btoa(String.fromCharCode(...bytes));
  
  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Please extract and transcribe ALL the text content from this PDF document. Include all paragraphs, headings, lists, and any other text you can see. Preserve the original structure and formatting as much as possible. Return ONLY the extracted text, no commentary or explanations.'
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:application/pdf;base64,${base64Data}`
                }
              }
            ]
          }
        ],
        max_tokens: 8000,
      }),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('OCR API error:', response.status, errorText);
      return '';
    }
    
    const data = await response.json();
    const extractedText = data.choices?.[0]?.message?.content || '';
    
    console.log(`OCR extracted ${extractedText.length} characters`);
    return extractedText;
  } catch (error) {
    console.error('OCR extraction error:', error);
    return '';
  }
}

serve(async (req) => {
  const startTime = Date.now();
  const clientIP = getClientIP(req);
  const userAgent = req.headers.get('user-agent') || '';
  
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const abuseCheck = detectAbuse(clientIP, userAgent);
    if (abuseCheck.isAbusive) {
      logRequest(clientIP, 403, userAgent, 'blocked', 0, Date.now() - startTime);
      return new Response(JSON.stringify({ error: 'Request blocked due to suspicious activity.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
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

    if (file.size > MAX_FILE_SIZE) {
      return new Response(JSON.stringify({ error: `File size exceeds maximum limit of ${MAX_FILE_SIZE / (1024 * 1024)}MB` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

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

    if (fileType === 'text/plain' || file.name.endsWith('.txt')) {
      text = await file.text();
    } 
    else if (fileType === 'application/pdf' || file.name.endsWith('.pdf')) {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      
      // Try standard extraction first
      text = extractPdfText(bytes);
      
      // If minimal text extracted, try OCR
      if (text.length < 100) {
        console.log('Standard PDF extraction yielded minimal text, attempting OCR...');
        const ocrText = await extractTextWithOCR(bytes, file.name);
        
        if (ocrText.length > text.length) {
          text = ocrText;
          console.log('Using OCR-extracted text');
        }
      }
      
      if (text.length < 50) {
        console.log('All extraction methods yielded minimal text');
        text = "Could not extract readable text from this PDF. The PDF may be:\n\n" +
               "• Password protected\n" +
               "• Corrupted or damaged\n" +
               "• Using unsupported encoding\n\n" +
               "Please try:\n" +
               "1. Copy and paste the text manually\n" +
               "2. Use a PDF to text converter tool\n" +
               "3. Upload a different format (TXT or DOCX)";
      }
    }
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
