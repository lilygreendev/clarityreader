import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Elements to remove entirely (navigation, ads, sidebars, etc.)
const REMOVE_PATTERNS = [
  /<header[^>]*>[\s\S]*?<\/header>/gi,
  /<footer[^>]*>[\s\S]*?<\/footer>/gi,
  /<nav[^>]*>[\s\S]*?<\/nav>/gi,
  /<aside[^>]*>[\s\S]*?<\/aside>/gi,
  /<form[^>]*>[\s\S]*?<\/form>/gi,
  /<iframe[^>]*>[\s\S]*?<\/iframe>/gi,
  /<button[^>]*>[\s\S]*?<\/button>/gi,
  /<script[^>]*>[\s\S]*?<\/script>/gi,
  /<style[^>]*>[\s\S]*?<\/style>/gi,
  /<noscript[^>]*>[\s\S]*?<\/noscript>/gi,
  /<svg[^>]*>[\s\S]*?<\/svg>/gi,
  /<figure[^>]*class="[^"]*(?:ad|advertisement|promo|sidebar|related|social|share|comment)[^"]*"[^>]*>[\s\S]*?<\/figure>/gi,
  /<div[^>]*class="[^"]*(?:ad|advertisement|promo|sidebar|related|social|share|comment|newsletter|subscribe|popup|modal|cookie|banner|menu|nav|footer|header)[^"]*"[^>]*>[\s\S]*?<\/div>/gi,
  /<section[^>]*class="[^"]*(?:ad|advertisement|promo|sidebar|related|social|share|comment|newsletter|subscribe)[^"]*"[^>]*>[\s\S]*?<\/section>/gi,
];

// Private/internal IP patterns to block (SSRF protection)
const BLOCKED_HOSTS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^169\.254\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^\[::1\]$/,
  /^\[fc00:/i,
  /^\[fd00:/i,
  /^\[fe80:/i,
];

// Rate limiting configuration
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 20;
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

// Abuse detection configuration
const SUSPICIOUS_USER_AGENTS = [
  /^$/,
  /curl/i, /wget/i, /python/i, /httpie/i, /postman/i,
  /bot/i, /spider/i, /crawler/i, /scraper/i,
];
const abuseTracker = new Map<string, { timestamps: number[]; flagged: boolean }>();
const ABUSE_WINDOW_MS = 10 * 1000;
const ABUSE_THRESHOLD = 8;

// Private/loopback IPs that must not be trusted as the client identity
const PRIVATE_IP_PATTERNS = [
  /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./, /^0\./, /^::1$/, /^fc/i, /^fd/i, /^fe80:/i, /^unknown$/i, /^$/,
];
function isPrivateIP(ip: string): boolean {
  return PRIVATE_IP_PATTERNS.some((p) => p.test(ip));
}
function getClientIP(req: Request): string {
  // Trust proxy-set headers first (cannot be forged by clients through Cloudflare/Supabase edge)
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf && !isPrivateIP(cf)) return cf;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real && !isPrivateIP(real)) return real;
  // Fall back to the rightmost non-private value in X-Forwarded-For (set by trusted infra)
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

function logRequest(ip: string, status: number, userAgent: string, url: string, duration: number) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    function: 'extract-url',
    ip,
    status,
    userAgent: userAgent?.substring(0, 100),
    durationMs: duration,
  };
  console.log(`[REQUEST] ${JSON.stringify(logEntry)}`);
}

function isBlockedHost(hostname: string): boolean {
  return BLOCKED_HOSTS.some(pattern => pattern.test(hostname));
}

function isPrivateIp(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (v.includes(':')) {
    if (v === '::' || v === '::1') return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v) || v.startsWith('64:ff9b:');
  }
  const p = v.split('.').map(Number);
  if (p.length !== 4 || p.some(n => isNaN(n))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) ||
    a >= 224;
}

class BlockedDestinationError extends Error {}
// The address does not exist (or cannot be looked up); still never fetched.
class UnknownHostError extends Error {}

// Resolve hostname and ensure every address is public
async function assertPublicHost(hostname: string): Promise<void> {
  const h = hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHost(hostname)) throw new BlockedDestinationError('blocked');
  if (/^[\d.]+$/.test(h) || h.includes(':')) {
    if (isPrivateIp(h)) throw new BlockedDestinationError('blocked');
    return;
  }
  const ips: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try { ips.push(...(await Deno.resolveDns(h, type))); } catch { /* ignore */ }
  }
  if (ips.length === 0) throw new UnknownHostError('not found');
  if (ips.some(isPrivateIp)) throw new BlockedDestinationError('blocked');
}

// Fetch following redirects manually, validating every hop
async function safeFetch(startUrl: string, headers: Record<string, string>): Promise<Response> {
  let current = startUrl;
  for (let hop = 0; hop < 5; hop++) {
    const u = new URL(current);
    if (!['http:', 'https:'].includes(u.protocol)) throw new BlockedDestinationError('scheme');
    await assertPublicHost(u.hostname);
    const res = await fetch(current, { headers, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location')!, current).toString();
      await res.body?.cancel();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects');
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
    logRequest(clientIP, 401, userAgent, 'unauthorized', Date.now() - startTime);
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // Abuse detection check
    const abuseCheck = detectAbuse(clientIP, userAgent);
    if (abuseCheck.isAbusive) {
      logRequest(clientIP, 403, userAgent, 'blocked', Date.now() - startTime);
      return new Response(JSON.stringify({ error: 'Request blocked due to suspicious activity.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    
    // Rate limiting check
    const rateLimit = checkRateLimit(clientIP);
    
    if (!rateLimit.allowed) {
      logRequest(clientIP, 429, userAgent, 'rate_limited', Date.now() - startTime);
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
    const { url } = body;
    
    if (!url || typeof url !== 'string') {
      return new Response(
        JSON.stringify({ error: 'URL is required and must be a string' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate URL format and scheme
    let urlObj: URL;
    try {
      urlObj = new URL(url);
    } catch {
      return new Response(
        JSON.stringify({ error: 'Invalid URL format' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Only allow http and https schemes
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      return new Response(
        JSON.stringify({ error: 'Only HTTP and HTTPS URLs are allowed' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // SSRF protection: block private/internal IPs
    if (isBlockedHost(urlObj.hostname)) {
      return new Response(
        JSON.stringify({ error: 'Access to internal/private networks is not allowed' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Fetching article');

    const origin = urlObj.origin;

    // Try multiple fetch strategies
    let response: Response | null = null;
    let lastError: string = '';
    
    const fetchStrategies: Record<string, string>[] = [
      // Strategy 1: Full browser headers
      {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        'Referer': origin,
      },
      // Strategy 2: Googlebot (some sites allow this)
      {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      // Strategy 3: Simple fetch
      {
        'User-Agent': 'Mozilla/5.0 (compatible)',
        'Accept': 'text/html,*/*',
      },
    ];

    for (const headers of fetchStrategies) {
      try {
        response = await safeFetch(url, headers);
        if (response.ok) {
          break;
        }
        lastError = `Status ${response.status}`;
      } catch (e) {
        if (e instanceof BlockedDestinationError) {
          return new Response(
            JSON.stringify({ error: 'Access to internal/private networks is not allowed' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        if (e instanceof UnknownHostError) {
          return new Response(
            JSON.stringify({ error: 'This address could not be found. Check the link and try again.' }),
            { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        lastError = e instanceof Error ? e.message : 'Fetch failed';
      }
    }

    if (!response || !response.ok) {
      if (response?.status === 403) {
        return new Response(
          JSON.stringify({ error: `This website (${urlObj.hostname}) blocks automated access. Try copying and pasting the text directly.` }),
          { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      console.error(`Failed to fetch URL: ${lastError}`);
      return new Response(
        JSON.stringify({ error: 'This page could not be opened. Check the link, or copy the text and paste it instead.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const html = await response.text();
    
    // Extract title first
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s*[-|–—]\s*.*$/, '').trim() : '';
    
    // Start with full HTML
    let content = html;
    
    // Remove unwanted elements
    for (const pattern of REMOVE_PATTERNS) {
      content = content.replace(pattern, '');
    }
    
    // Try to extract the main article content using priority order
    let mainContent = '';
    
    // Priority 1: Look for article tag with content
    const articleMatch = content.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch && articleMatch[1].length > 500) {
      mainContent = articleMatch[1];
    }
    
    // Priority 2: Look for specific content containers
    if (!mainContent) {
      const contentPatterns = [
        /<div[^>]*class="[^"]*(?:article-body|article-content|story-body|post-content|entry-content|content-body|main-content)[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
        /<div[^>]*id="[^"]*(?:article-body|article-content|story-body|post-content|entry-content|content-body|main-content)[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
        /<section[^>]*class="[^"]*(?:article|content|story|post)[^"]*"[^>]*>([\s\S]*?)<\/section>/i,
      ];
      
      for (const pattern of contentPatterns) {
        const match = content.match(pattern);
        if (match && match[1].length > 500) {
          mainContent = match[1];
          break;
        }
      }
    }
    
    // Priority 3: Look for main tag
    if (!mainContent) {
      const mainMatch = content.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
      if (mainMatch && mainMatch[1].length > 300) {
        mainContent = mainMatch[1];
      }
    }
    
    // Priority 4: Extract all paragraphs from body
    if (!mainContent) {
      const bodyMatch = content.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      if (bodyMatch) {
        mainContent = bodyMatch[1];
      } else {
        mainContent = content;
      }
    }
    
    // Clean the content and convert to text
    
    // Remove citation/reference superscripts (e.g. Wikipedia [1], [25], superscript numbers)
    let text = mainContent
      // Remove Wikipedia citation superscripts entirely
      .replace(/<sup[^>]*class="[^"]*reference[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
      .replace(/<sup[^>]*>\s*\[?\d+\]?\s*<\/sup>/gi, '')
      // Remove Wikipedia-style mw-ref links (citation anchors)
      .replace(/<a[^>]*class="[^"]*mw-ref[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '')
      // Non-citation <sup> tags: replace with space to avoid word merging
      .replace(/<\/?sup[^>]*>/gi, ' ')
      // Remove entire reference/citation list sections
      .replace(/<ol[^>]*class="[^"]*references[^"]*"[^>]*>[\s\S]*?<\/ol>/gi, '')
      // Remove Wikipedia infobox hidden/collapsed content like birth date templates
      .replace(/<span[^>]*class="[^"]*(?:bday|dday|noprint|mw-editsection)[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
      // Add double newlines around block elements for consistent line separation
      .replace(/<\/(div|td|th|tr|dt|dd|caption|li)>/gi, '\n\n')
      .replace(/<(div|td|th|tr|dt|dd|caption)[^>]*>/gi, '\n\n')
      .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n\n$1\n\n')
      .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>([\s\S]*?)/gi, '\n\n• ')
      .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n\n"$1"\n\n')
      // Insert space between adjacent closing/opening inline tags to prevent word-boundary loss
      .replace(/<\/(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)>\s*<(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)[^>]*>/gi, '</$1> <$2>')
      // Also insert space before opening inline tags when preceded by text
      .replace(/([^>\s])<(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)[^>]*>/gi, '$1 <$2>')
      // Insert space after closing inline tags when followed by text
      .replace(/<\/(span|a|b|strong|i|em|u|sub|sup|small|big|abbr|cite|code|time)>([^<\s])/gi, '</$1> $2')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'")
      .replace(/&rdquo;/g, '"')
      .replace(/&ldquo;/g, '"')
      .replace(/&mdash;/g, '—')
      .replace(/&ndash;/g, '–')
      .replace(/&hellip;/g, '...')
      .replace(/&#\d+;/g, '')
      // Remove leftover bare citation numbers glued to words:
      // Match a lowercase letter followed by 1-3 digits, but only when NOT preceded by
      // a digit or uppercase letter (to preserve dates like "July 1783" and "aged 47")
      .replace(/([a-z])(\d{1,3})(?=[\s.,;:!?\)\]"']|$)/g, '$1')
      // Remove bracketed citation references like [1] [25] [edit]
      .replace(/\[\d+\]/g, '')
      .replace(/\[edit\]/gi, '')
      // Remove duplicate date patterns from Wikipedia birth/death templates
      // e.g. "(1783-07-24)24 July 1783" → "24 July 1783"
      .replace(/\(\d{4}-\d{2}-\d{2}\)\s*/g, '')
      // Collapse runs of whitespace/newlines
      .replace(/\n\s*\n\s*\n+/g, '\n\n')
      .replace(/[ \t]+/g, ' ')
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n\n')
      .trim();
    
    // Filter out very short lines
    const lines = text.split('\n\n');
    const filteredLines = lines.filter(line => {
      const trimmed = line.trim();
      return trimmed.length > 30 || trimmed.startsWith('•');
    });
    text = filteredLines.join('\n\n');
    
    // Add title if found and not already present
    if (title && !text.toLowerCase().startsWith(title.toLowerCase().substring(0, 20))) {
      text = title + '\n\n' + text;
    }
    
    // Limit length
    if (text.length > 50000) {
      text = text.substring(0, 50000) + '\n\n[Content truncated...]';
    }

    logRequest(clientIP, 200, userAgent, url, Date.now() - startTime);

    return new Response(
      JSON.stringify({ text, title }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('URL extraction error:', error);
    logRequest(clientIP, 500, userAgent, 'error', Date.now() - startTime);
    return new Response(
      JSON.stringify({ error: 'Failed to extract content. Please try again.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});