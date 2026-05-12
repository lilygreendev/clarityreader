import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_TEXT_LENGTH = 5000;

// Rate limiting configuration
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 15;
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

// Abuse detection
const SUSPICIOUS_USER_AGENTS = [/^$/, /curl/i, /wget/i, /python/i, /httpie/i, /postman/i, /bot/i, /spider/i, /crawler/i, /scraper/i];
const abuseTracker = new Map<string, { timestamps: number[]; flagged: boolean }>();
const ABUSE_WINDOW_MS = 10 * 1000;
const ABUSE_THRESHOLD = 8;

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const clientIP = getClientIP(req);
  const userAgent = req.headers.get('user-agent') || '';

  // API key validation
  const clientKey = req.headers.get('apikey');
  const expectedKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!clientKey || clientKey !== expectedKey) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // JWT auth validation — require authenticated user for costly TTS
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  );

  const token = authHeader.replace('Bearer ', '');
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
  if (claimsError || !claimsData?.claims?.sub) {
    return new Response(JSON.stringify({ error: 'Invalid or expired session. Please sign in.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Abuse detection
  const abuseCheck = detectAbuse(clientIP, userAgent);
  if (abuseCheck.isAbusive) {
    return new Response(JSON.stringify({ error: 'Request blocked due to suspicious activity.' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Rate limiting
  const rateLimit = checkRateLimit(clientIP);
  if (!rateLimit.allowed) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '60' },
    });
  }

  try {
    const apiKey = Deno.env.get('MINIMAX_API_KEY');
    const groupId = Deno.env.get('MINIMAX_GROUP_ID');

    if (!apiKey || !groupId) {
      return new Response(
        JSON.stringify({ error: 'MiniMax API not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const { text, voice_id, speed } = body;

    if (!text || typeof text !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Text is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return new Response(
        JSON.stringify({ error: `Text too long. Maximum ${MAX_TEXT_LENGTH} characters.` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // MiniMax T2A v2 API
    const response = await fetch(
      `https://api.minimaxi.chat/v1/t2a_v2?GroupId=${groupId}`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'speech-01-turbo',
          text: text,
          stream: false,
          voice_setting: {
            voice_id: voice_id || 'male-qn-qingse',
            speed: speed || 1.0,
            vol: 1.0,
            pitch: 0,
          },
          audio_setting: {
            sample_rate: 32000,
            bitrate: 128000,
            format: 'mp3',
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('MiniMax API error:', response.status, errorText);
      return new Response(
        JSON.stringify({ error: 'TTS service error' }),
        { status: response.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const result = await response.json();

    if (result.base_resp?.status_code !== 0) {
      return new Response(
        JSON.stringify({ error: 'TTS processing failed' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const audioHex = result.data?.audio;
    if (!audioHex) {
      return new Response(
        JSON.stringify({ error: 'No audio data returned' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Convert hex to binary
    const bytes = new Uint8Array(audioHex.length / 2);
    for (let i = 0; i < audioHex.length; i += 2) {
      bytes[i / 2] = parseInt(audioHex.substring(i, i + 2), 16);
    }

    return new Response(bytes, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'audio/mpeg',
        'Content-Length': bytes.length.toString(),
      },
    });
  } catch (error) {
    console.error('Edge function error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
