import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getAuthedUserId } from "../_shared/auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Rate limiting configuration
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 15; // 15 requests per minute
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

// Abuse detection
const SUSPICIOUS_USER_AGENTS = [/^$/, /curl/i, /wget/i, /python/i, /bot/i, /scraper/i];
const abuseTracker = new Map<string, { timestamps: number[]; flagged: boolean }>();
const ABUSE_WINDOW_MS = 10 * 1000; // 10 seconds
const ABUSE_THRESHOLD = 8; // 8 requests in 10 seconds = abuse

const PRIVATE_IP_PATTERNS = [
  /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./, /^0\./, /^::1$/, /^fc/i, /^fd/i, /^fe80:/i, /^unknown$/i, /^$/,
];
function isPrivateIP(ip: string): boolean {
  return PRIVATE_IP_PATTERNS.some((p) => p.test(ip));
}
// Get client IP from request — prefer trusted proxy headers, fall back to rightmost XFF entry
function getClientIP(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf && !isPrivateIP(cf)) return cf;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real && !isPrivateIP(real)) return real;
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((p) => p.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!isPrivateIP(parts[i])) return parts[i];
    }
  }
  return 'unknown';
}

// Check rate limit for IP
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

// Detect potential abuse
function detectAbuse(ip: string, userAgent: string): boolean {
  // Check for suspicious user agents
  if (SUSPICIOUS_USER_AGENTS.some(pattern => pattern.test(userAgent))) {
    console.log(`[ABUSE] Suspicious user agent from ${ip}: ${userAgent}`);
    return true;
  }
  
  // Track rapid requests
  const now = Date.now();
  const tracker = abuseTracker.get(ip) || { timestamps: [], flagged: false };
  
  // Clean old timestamps
  tracker.timestamps = tracker.timestamps.filter(t => now - t < ABUSE_WINDOW_MS);
  tracker.timestamps.push(now);
  
  if (tracker.timestamps.length >= ABUSE_THRESHOLD) {
    tracker.flagged = true;
    console.log(`[ABUSE] Rapid requests from ${ip}: ${tracker.timestamps.length} in ${ABUSE_WINDOW_MS}ms`);
  }
  
  abuseTracker.set(ip, tracker);
  return tracker.flagged;
}

// Log request details
function logRequest(ip: string, fileName: string, fileSize: number, duration: number, success: boolean): void {
  console.log(JSON.stringify({
    type: 'parse-document-request',
    ip,
    fileSize,
    duration,
    success,
    timestamp: new Date().toISOString()
  }));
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

  // Prefer the central directory. Many DOCX files use a data descriptor, which
  // leaves the compressed size as 0 in local headers and breaks local scanning.
  for (let offset = 0; offset < bytes.length - 46; offset++) {
    if (bytes[offset] === 0x50 && bytes[offset + 1] === 0x4B &&
        bytes[offset + 2] === 0x01 && bytes[offset + 3] === 0x02) {
      const compressionMethod = readUint16LE(bytes, offset + 10);
      const compressedSize = readUint32LE(bytes, offset + 20);
      const fileNameLength = readUint16LE(bytes, offset + 28);
      const extraFieldLength = readUint16LE(bytes, offset + 30);
      const fileCommentLength = readUint16LE(bytes, offset + 32);
      const localHeaderOffset = readUint32LE(bytes, offset + 42);
      const fileNameBytes = bytes.slice(offset + 46, offset + 46 + fileNameLength);
      const fileName = new TextDecoder().decode(fileNameBytes);

      if (bytes[localHeaderOffset] === 0x50 && bytes[localHeaderOffset + 1] === 0x4B &&
          bytes[localHeaderOffset + 2] === 0x03 && bytes[localHeaderOffset + 3] === 0x04) {
        const localFileNameLength = readUint16LE(bytes, localHeaderOffset + 26);
        const localExtraFieldLength = readUint16LE(bytes, localHeaderOffset + 28);
        const dataOffset = localHeaderOffset + 30 + localFileNameLength + localExtraFieldLength;
        entries.push({ fileName, compressedSize, compressionMethod, dataOffset });
      }

      offset += 46 + fileNameLength + extraFieldLength + fileCommentLength - 1;
    }
  }

  if (entries.length > 0) return entries;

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
  writer.write(buffer);
  writer.close();
  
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

async function extractDocxText(bytes: Uint8Array): Promise<string> {
  // Verify ZIP signature
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
    throw new Error('Invalid DOCX format');
  }

  const entries = parseZipEntries(bytes);
  const docEntry = entries.find(e => e.fileName === 'word/document.xml');
  
  if (!docEntry) {
    throw new Error('No document.xml found');
  }
  
  const readEntry = async (entry: typeof docEntry): Promise<string> => {
    const compressed = bytes.slice(entry.dataOffset, entry.dataOffset + entry.compressedSize);
    if (entry.compressionMethod === 0) return new TextDecoder().decode(compressed);
    if (entry.compressionMethod === 8) return new TextDecoder().decode(await decompressDeflate(compressed));
    throw new Error('Unsupported compression');
  };
  const xml = await readEntry(docEntry);

  // List styles: which lists are bulleted and which are numbered.
  const listFormat = new Map<string, string>(); // "numId:level" -> Word number format
  const numberingEntry = entries.find(e => e.fileName === 'word/numbering.xml');
  if (numberingEntry) {
    try {
      const numbering = await readEntry(numberingEntry);
      const abstractFormats = new Map<string, Map<string, string>>();
      for (const m of numbering.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
        const levels = new Map<string, string>();
        for (const l of m[2].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
          levels.set(l[1], l[2].match(/<w:numFmt\b[^>]*w:val="([^"]+)"/)?.[1] ?? 'bullet');
        }
        abstractFormats.set(m[1], levels);
      }
      for (const m of numbering.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
        const abstractId = m[2].match(/<w:abstractNumId\b[^>]*w:val="(\d+)"/)?.[1];
        for (const [level, format] of abstractFormats.get(abstractId ?? '') ?? []) listFormat.set(`${m[1]}:${level}`, format);
      }
    } catch { /* an unreadable list style falls back to bullets */ }
  }
  const counters = new Map<string, number>();
  /** The marker a list paragraph shows in Word ("• " or "3. "), or '' for ordinary paragraphs. */
  const listMarker = (block: string): string => {
    const numPr = block.match(/<w:numPr>([\s\S]*?)<\/w:numPr>/)?.[1];
    if (!numPr) return '';
    const numId = numPr.match(/<w:numId\b[^>]*w:val="(\d+)"/)?.[1] ?? '0';
    if (numId === '0') return '';
    const level = numPr.match(/<w:ilvl\b[^>]*w:val="(\d+)"/)?.[1] ?? '0';
    const format = listFormat.get(`${numId}:${level}`) ?? 'bullet';
    if (format === 'none') return '';
    if (format === 'bullet') return '• ';
    const key = `${numId}:${level}`;
    const next = (counters.get(key) ?? 0) + 1;
    counters.set(key, next);
    // A new item restarts the numbering of the levels nested under it.
    for (const k of counters.keys()) if (k.startsWith(`${numId}:`) && Number(k.split(':')[1]) > Number(level)) counters.delete(k);
    return `${next}. `;
  };
  
  const decodeXml = (value: string) => value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

  // Extract text from paragraphs, preserving explicit Word line breaks.
  const paragraphs: string[] = [];
  const paraBlocks = xml.split('</w:p>');
  
  for (const block of paraBlocks) {
    const paraText = block
      .replace(/<w:(br|cr)\b[^>]*\/>/g, '\n')
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g, (_, text) => decodeXml(text))
      .replace(/<[^>]+>/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .trim();
    if (paraText.trim()) {
      paragraphs.push(listMarker(block) + paraText);
    }
  }
  
  return paragraphs.join('\n\n');
}

async function extractEpubText(bytes: Uint8Array): Promise<string> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) {
    throw new Error('Invalid EPUB format');
  }

  const entries = parseZipEntries(bytes);

  // Helper: get file content as string
  async function getEntryText(entry: ZipEntry): Promise<string> {
    const data = bytes.slice(entry.dataOffset, entry.dataOffset + entry.compressedSize);
    if (entry.compressionMethod === 0) {
      return new TextDecoder().decode(data);
    } else if (entry.compressionMethod === 8) {
      const decompressed = await decompressDeflate(data);
      return new TextDecoder().decode(decompressed);
    }
    return '';
  }

  // 1. Read container.xml to find the OPF file
  const containerEntry = entries.find(e => e.fileName === 'META-INF/container.xml');
  let opfPath = '';
  if (containerEntry) {
    const containerXml = await getEntryText(containerEntry);
    const rootfileMatch = containerXml.match(/full-path="([^"]+)"/);
    if (rootfileMatch) opfPath = rootfileMatch[1];
  }

  // 2. Read OPF to get ordered spine of content files
  const opfEntry = entries.find(e => e.fileName === opfPath);
  let contentFiles: string[] = [];
  
  if (opfEntry) {
    const opfXml = await getEntryText(opfEntry);
    const opfDir = opfPath.includes('/') ? opfPath.substring(0, opfPath.lastIndexOf('/') + 1) : '';
    
    // Parse manifest: id -> href
    const manifest = new Map<string, string>();
    const itemRegex = /<item\s[^>]*id="([^"]*)"[^>]*href="([^"]*)"[^>]*/g;
    let match;
    while ((match = itemRegex.exec(opfXml)) !== null) {
      manifest.set(match[1], opfDir + match[2]);
    }
    
    // Parse spine order
    const spineRegex = /<itemref\s[^>]*idref="([^"]*)"/g;
    while ((match = spineRegex.exec(opfXml)) !== null) {
      const href = manifest.get(match[1]);
      if (href) contentFiles.push(href);
    }
  }

  // Fallback: find all xhtml/html files sorted by name
  if (contentFiles.length === 0) {
    contentFiles = entries
      .filter(e => /\.(xhtml|html|htm)$/i.test(e.fileName) && !e.fileName.includes('toc'))
      .sort((a, b) => a.fileName.localeCompare(b.fileName))
      .map(e => e.fileName);
  }

  // 3. Extract text from each content file in spine order
  const allText: string[] = [];
  for (const cf of contentFiles) {
    const entry = entries.find(e => e.fileName === cf);
    if (!entry) continue;
    
    const html = await getEntryText(entry);
    
    // Strip HTML tags but preserve structure
    const text = html
      // The page title, styles and scripts are not part of the reading text.
      .replace(/<head\b[\s\S]*?<\/head>/gi, '')
      .replace(/<(script|style|title)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<(br|hr)\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n\n')
      .replace(/<(li)[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code)))
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    
    if (text.length > 10) {
      allText.push(text);
    }
  }

  return allText.join('\n\n');
}

function extractPdfText(bytes: Uint8Array): string {
  const content = new TextDecoder('latin1').decode(bytes);

  // Collect text items with their stream-order position
  interface TextItem { text: string; order: number }
  const items: TextItem[] = [];
  let order = 0;

  // Track text positioning operators for line break detection
  // We scan BT...ET blocks and look for Td/TD/Tm/T* operators
  const streamBlocks = content.match(/BT[\s\S]*?ET/g) || [];

  for (const block of streamBlocks) {
    // Split into operator tokens
    const ops = block.split(/\r?\n/);
    let prevY: number | null = null;
    let lineBuffer: string[] = [];

    const flushLine = () => {
      if (lineBuffer.length > 0) {
        const joined = lineBuffer.join('').trim();
        if (joined) {
          items.push({ text: joined, order: order++ });
        }
        lineBuffer = [];
      }
    };

    for (const line of ops) {
      const trimmed = line.trim();

      // Detect line-positioning operators that signal a new line
      // Td, TD: move to next line with tx ty
      const tdMatch = trimmed.match(/^([-\d.]+)\s+([-\d.]+)\s+T[dD]$/);
      if (tdMatch) {
        const ty = parseFloat(tdMatch[2]);
        // Any non-zero vertical movement means a new line
        if (Math.abs(ty) > 0.5) {
          flushLine();
        }
      }

      // T* operator = move to start of next line
      if (trimmed === "T*") {
        flushLine();
      }

      // Tm: set text matrix — column 5 (index 4,5 = tx,ty)
      const tmMatch = trimmed.match(/^([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+Tm$/);
      if (tmMatch) {
        const ty = parseFloat(tmMatch[6]);
        if (prevY !== null && Math.abs(ty - prevY) > 1) {
          flushLine();
        }
        prevY = ty;
      }

      // Extract Tj strings
      const tjMatches = trimmed.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)\s*Tj/g) || [];
      for (const m of tjMatches) {
        const text = m.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)/)?.[1] || '';
        if (text) lineBuffer.push(decodePdfStr(text));
      }

      // Extract TJ arrays
      const tjArrays = trimmed.match(/\[((?:\([^)]*\)|[^\]])*)\]\s*TJ/gi) || [];
      for (const arr of tjArrays) {
        const inner = arr.match(/\[((?:\([^)]*\)|[^\]])*)\]/)?.[1] || '';
        const strings = inner.match(/\(([^)]*)\)/g) || [];
        const piece = strings.map(s => decodePdfStr(s.slice(1, -1))).join('');
        if (piece) lineBuffer.push(piece);
      }

      // ' and " operators also imply a new line + show text
      const quoteMatch = trimmed.match(/^\(([^)\\]*(?:\\.[^)\\]*)*)\)\s*'$/);
      if (quoteMatch) {
        flushLine();
        const text = decodePdfStr(quoteMatch[1]);
        if (text) lineBuffer.push(text);
      }
    }

    flushLine();
  }

  // If BT/ET parsing yields little, fall back to simple regex extraction
  if (items.length === 0) {
    const tjAll = content.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)\s*Tj/g) || [];
    for (const m of tjAll) {
      const text = m.match(/\(([^)\\]*(?:\\.[^)\\]*)*)\)/)?.[1] || '';
      if (text) {
        const decoded = decodePdfStr(text).trim();
        if (decoded && /[a-zA-Z]{2,}/.test(decoded)) {
          items.push({ text: decoded, order: order++ });
        }
      }
    }

    const tjArrayAll = content.match(/\[((?:\([^)]*\)|[^\]])*)\]\s*TJ/gi) || [];
    for (const arr of tjArrayAll) {
      const inner = arr.match(/\[((?:\([^)]*\)|[^\]])*)\]/)?.[1] || '';
      const strings = inner.match(/\(([^)]*)\)/g) || [];
      const piece = strings.map(s => decodePdfStr(s.slice(1, -1))).join('');
      if (piece.trim() && /[a-zA-Z]{2,}/.test(piece)) {
        items.push({ text: piece.trim(), order: order++ });
      }
    }

    // Simple join with space for fallback
    return items.map(i => i.text).join(' ').replace(/\s+/g, ' ').trim();
  }

  // Join items with newlines (each item is a line from the PDF)
  const lines = items.map(i => i.text);

  // Merge lines: consecutive short fragments that look like continuation get merged
  const merged: string[] = [];
  for (const line of lines) {
    if (!line) continue;
    merged.push(line);
  }

  return merged.join('\n').replace(/\n{3,}/g, '\n\n').trim();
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

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function attemptOcr(fileDataBase64: string): Promise<string | null> {
  try {
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) return null;

    const ocrResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'system',
            content: 'You are an OCR text extraction tool. Extract ALL text content from the provided PDF document. Preserve the original line breaks and paragraph structure exactly as they appear. Use single newlines for line breaks within sections and double newlines between paragraphs or major sections. Do not add any commentary, headers, or formatting — output only the raw extracted text exactly as it appears in the document.'
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract all text from this PDF document, preserving line breaks:' },
              { type: 'image_url', image_url: { url: `data:application/pdf;base64,${fileDataBase64}` } }
            ]
          }
        ],
      }),
    });

    if (ocrResponse.ok) {
      const ocrData = await ocrResponse.json();
      const ocrText = ocrData.choices?.[0]?.message?.content?.trim();
      if (ocrText && ocrText.length > 50) {
        console.log(`OCR extracted ${ocrText.length} chars successfully`);
        return ocrText;
      }
    } else {
      const errText = await ocrResponse.text();
      console.warn(`OCR API returned ${ocrResponse.status}: ${errText.substring(0, 200)}`);
    }
  } catch (ocrError) {
    console.warn('OCR fallback failed:', ocrError);
  }
  return null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // API key validation
  const clientKey = req.headers.get('apikey');
  const expectedKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!clientKey || clientKey !== expectedKey) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const startTime = Date.now();
  const clientIP = getClientIP(req);
  const userAgent = req.headers.get('user-agent') || '';
  let fileName = 'unknown';
  let fileSize = 0;

  try {
    // Check for abuse
    if (detectAbuse(clientIP, userAgent)) {
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'Request blocked due to suspicious activity' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check rate limit
    if (!checkRateLimit(clientIP)) {
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Enforce a server-side payload size limit before reading body into memory.
    // 15 MB accounts for base64 overhead on a ~10 MB raw file.
    const MAX_BODY_BYTES = 15 * 1024 * 1024;
    const MAX_FILE_DATA_BYTES = 14 * 1024 * 1024; // base64 of ~10 MB raw
    const contentLengthHeader = req.headers.get('content-length');
    if (contentLengthHeader) {
      const declared = parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
        logRequest(clientIP, fileName, declared, Date.now() - startTime, false);
        return new Response(JSON.stringify({ error: 'File too large' }), {
          status: 413,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Try to parse request body
    const bodyText = await req.text();
    fileSize = bodyText.length;

    if (bodyText.length > MAX_BODY_BYTES) {
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'File too large' }), {
        status: 413,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!bodyText || bodyText.length === 0) {
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'Empty request body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    let fileData: string;
    let recognise = false;
    try {
      const parsed = JSON.parse(bodyText);
      fileData = parsed.fileData;
      // Set by the app when it has already found no selectable text in a PDF.
      recognise = parsed.recognise === true;
      fileName = parsed.fileName || 'unknown';
    } catch (parseError) {
      console.error('JSON parse error:', parseError);
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'Invalid JSON in request body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    if (!fileData || !fileName) {
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'No file provided' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (fileData.length > MAX_FILE_DATA_BYTES) {
      logRequest(clientIP, fileName, fileData.length, Date.now() - startTime, false);
      return new Response(JSON.stringify({ error: 'File too large' }), {
        status: 413,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Processing file, data length: ${fileData.length}`);
    const bytes = base64ToUint8Array(fileData);
    let text = '';

    if (fileName.toLowerCase().endsWith('.txt')) {
      text = new TextDecoder().decode(bytes);
    } 
    else if (fileName.toLowerCase().endsWith('.pdf') && recognise) {
      // The app read this PDF on the device and found a scan: go straight to
      // text recognition instead of scanning megabytes of image data for text.
      const userId = await getAuthedUserId(req);
      if (!userId) {
        return new Response(JSON.stringify({ requiresAuth: true, error: 'Sign in to use AI text recognition.' }), {
          status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const ocrText = await attemptOcr(fileData);
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, Boolean(ocrText));
      return new Response(JSON.stringify(ocrText ? { text: ocrText, fileName, recognised: true } : { unreadable: true, fileName }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    else if (fileName.toLowerCase().endsWith('.pdf')) {
      text = extractPdfText(bytes);
      
      // Check text quality: too short, or too few letters relative to length (garbled)
      const letterCount = (text.match(/[a-zA-Z]/g) || []).length;
      const needsOcr = text.length < 100 || (text.length > 0 && letterCount / text.length < 0.3);
      
      if (needsOcr) {
        console.log(`PDF extraction quality poor (${text.length} chars, ${letterCount} letters), attempting OCR via AI...`);
        const userId = await getAuthedUserId(req);
        const ocrText = userId ? await attemptOcr(fileData) : null;
        if (ocrText) {
          text = ocrText;
        } else if (!userId && text.length < 50) {
          return new Response(JSON.stringify({ requiresAuth: true, error: 'Sign in to use AI text recognition.' }), {
            status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        } else if (text.length < 50) {
          text = "Could not extract text from this PDF. It may be image-based or use custom encoding. Please copy the text manually or try a different format.";
        }
      }
    }
    else if (fileName.toLowerCase().endsWith('.docx')) {
      try {
        text = await extractDocxText(bytes);
        if (text.length < 10) {
          text = "Could not extract text from this document. Please save as .txt or copy the text manually.";
        }
      } catch (e) {
        console.error('DOCX error:', e);
        text = "Could not extract text from this document. Please save as .txt or copy the text manually.";
      }
    }
    else if (fileName.toLowerCase().endsWith('.epub')) {
      try {
        text = await extractEpubText(bytes);
        if (text.length < 10) {
          text = "Could not extract text from this EPUB. The file may use an unsupported format.";
        }
      } catch (e) {
        console.error('EPUB error:', e);
        text = "Could not extract text from this EPUB. Please try converting to PDF or TXT.";
      }
    }

    // A file with no readable text is reported as such, never loaded as if it were the document.
    if (text.startsWith('Could not extract text')) {
      logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
      return new Response(JSON.stringify({ unreadable: true, error: text, fileName }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Extracted ${text.length} characters`);
    logRequest(clientIP, fileName, fileSize, Date.now() - startTime, true);
    
    return new Response(JSON.stringify({ text, fileName }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error:', error);
    logRequest(clientIP, fileName, fileSize, Date.now() - startTime, false);
    return new Response(JSON.stringify({ error: 'Failed to process file' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
