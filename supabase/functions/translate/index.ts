import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_TEXT_LENGTH = 50000;
const VALID_LANG_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;

// Rate limiting configuration
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 60;
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

// Abuse detection configuration
const SUSPICIOUS_USER_AGENTS = [
  /^$/,
  /curl/i, /wget/i, /python/i, /httpie/i, /postman/i,
  /bot/i, /spider/i, /crawler/i, /scraper/i,
];
const abuseTracker = new Map<string, { timestamps: number[]; flagged: boolean }>();
const ABUSE_WINDOW_MS = 10 * 1000;
const ABUSE_THRESHOLD = 15;

const PRIVATE_IP_PATTERNS = [
  /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./, /^0\./, /^::1$/, /^fc/i, /^fd/i, /^fe80:/i, /^unknown$/i, /^$/,
];
function isPrivateIP(ip: string): boolean {
  return PRIVATE_IP_PATTERNS.some((p) => p.test(ip));
}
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

function logRequest(ip: string, status: number, userAgent: string, textLength: number, targetLang: string, duration: number) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    function: 'translate',
    ip,
    status,
    userAgent: userAgent?.substring(0, 100),
    textLength,
    targetLang,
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

  // API key validation
  const clientKey = req.headers.get('apikey');
  const expectedKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!clientKey || clientKey !== expectedKey) {
    logRequest(clientIP, 401, userAgent, 0, 'unknown', Date.now() - startTime);
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // Abuse detection check
    const abuseCheck = detectAbuse(clientIP, userAgent);
    if (abuseCheck.isAbusive) {
      logRequest(clientIP, 403, userAgent, 0, 'unknown', Date.now() - startTime);
      return new Response(JSON.stringify({ error: 'Request blocked due to suspicious activity.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    // Rate limiting check
    const rateLimit = checkRateLimit(clientIP);
    
    if (!rateLimit.allowed) {
      logRequest(clientIP, 429, userAgent, 0, 'unknown', Date.now() - startTime);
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

    const body = await req.json();
    const { text, targetLang, sourceLang = 'en' } = body;

    // Input validation
    if (!text || typeof text !== 'string') {
      return new Response(JSON.stringify({ error: 'Text parameter is required and must be a string' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return new Response(JSON.stringify({ error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!targetLang || typeof targetLang !== 'string' || !VALID_LANG_PATTERN.test(targetLang)) {
      return new Response(JSON.stringify({ error: 'Invalid target language code' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (typeof sourceLang !== 'string' || !VALID_LANG_PATTERN.test(sourceLang)) {
      return new Response(JSON.stringify({ error: 'Invalid source language code' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    console.log(`Translating from ${sourceLang} to ${targetLang}: ${text.substring(0, 50)}...`);

    // Use Google Translate API (free tier via unofficial endpoint)
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    
    let translatedText = '';
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Google translate status ${response.status}`);
      const data = await response.json();
      if (data && data[0]) {
        for (const segment of data[0]) {
          if (segment[0]) translatedText += segment[0];
        }
      }
    } catch (e) {
      console.warn('Primary translation failed, using AI fallback:', e);
    }

    // Fallback: AI translation when the free endpoint is rate-limited or down
    if (!translatedText) {
      const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
      if (!LOVABLE_API_KEY) throw new Error('Translation service unavailable');
      const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [
            { role: 'system', content: `Translate the user's text from language code "${sourceLang}" to language code "${targetLang}". Return ONLY the translation, preserving line breaks. No notes.` },
            { role: 'user', content: text },
          ],
        }),
      });
      if (!aiRes.ok) {
        console.error('AI translation error:', aiRes.status, await aiRes.text());
        throw new Error('Translation service unavailable');
      }
      const aiData = await aiRes.json();
      translatedText = (aiData.choices?.[0]?.message?.content || '').trim();
    }

    if (!translatedText) {
      throw new Error('Could not parse translation response');
    }

    logRequest(clientIP, 200, userAgent, text.length, targetLang, Date.now() - startTime);

    return new Response(JSON.stringify({ result: translatedText }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in translate function:', error);
    logRequest(clientIP, 500, userAgent, 0, 'error', Date.now() - startTime);
    return new Response(JSON.stringify({ error: 'Translation failed. Please try again.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});