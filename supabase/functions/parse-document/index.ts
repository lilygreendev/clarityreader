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
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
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
      
      const decoder = new TextDecoder('utf-8', { fatal: false });
      const content = decoder.decode(bytes);
      
      // Extract readable text portions
      const textMatches = content.match(/\(([^)]+)\)/g) || [];
      const extractedParts: string[] = [];
      
      for (const match of textMatches) {
        const cleaned = match.slice(1, -1)
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .trim();
        
        if (cleaned.length > 2 && /[a-zA-Z]/.test(cleaned)) {
          extractedParts.push(cleaned);
        }
      }
      
      text = extractedParts.join(' ').replace(/\s+/g, ' ').trim();
      
      if (text.length < 50) {
        text = "Could not extract text from this PDF. The PDF may be image-based or encrypted. Please try copying the text manually.";
      }
    }
    // For Word documents
    else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || file.name.endsWith('.docx')) {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const decoder = new TextDecoder('utf-8', { fatal: false });
      const content = decoder.decode(bytes);
      
      // Extract text from DOCX XML
      const textMatches = content.match(/<w:t[^>]*>([^<]+)<\/w:t>/g) || [];
      const extractedParts = textMatches.map(match => {
        const textContent = match.replace(/<[^>]+>/g, '');
        return textContent;
      });
      
      text = extractedParts.join(' ').replace(/\s+/g, ' ').trim();
      
      if (text.length < 20) {
        text = "Could not extract text from this document. Please try copying the text manually.";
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