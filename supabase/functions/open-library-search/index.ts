import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_QUERY_LENGTH = 100;
const MAX_QUERY_WORDS = 12;
const MAX_RESULTS = 20;
const DEFAULT_RESULTS = 10;
const MAX_PAGE = 20;
const OPEN_LIBRARY_TIMEOUT_MS = 10000;

// Per-device guard. The service-wide guard — one request per second for the
// whole service, held in the database — is claimed below.
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

const SUSPICIOUS_USER_AGENTS = [
  /^$/,
  /curl/i, /wget/i, /python/i, /httpie/i, /postman/i,
  /bot/i, /spider/i, /crawler/i, /scraper/i,
];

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

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = rateLimitMap.get(ip);
  if (!record || now > record.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (record.count >= MAX_REQUESTS_PER_WINDOW) return false;
  record.count++;
  return true;
}

/**
 * The same guard the app applies before handing typed words to another site:
 * passages, file names, links and addresses are never sent anywhere.
 */
function safeQuery(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const q = raw.trim();
  if (!q || q.length > MAX_QUERY_LENGTH || /[\r\n\t]/.test(q)) return null;
  if (q.split(/\s+/).length > MAX_QUERY_WORDS) return null;
  if (/[\\/@]|:\/\/|\bwww\./i.test(q)) return null;
  if (/\.[a-z0-9]{2,5}$/i.test(q) || /\S\.(pdf|docx?|txt|epub|rtf|odt|html?|mobi|azw3?|com|org|net|io|app)\b/i.test(q)) return null;
  return q;
}

interface OpenLibraryDoc {
  key?: unknown;
  title?: unknown;
  author_name?: unknown;
  first_publish_year?: unknown;
  language?: unknown;
}

/** A pointer to one Open Library work. Nothing here carries text or rights. */
interface OpenLibraryRecord {
  provider: 'Open Library';
  providerId: string;
  title: string;
  authors: string;
  firstPublishYear: number | null;
  languages: string[];
  url: string;
}

function toRecord(doc: OpenLibraryDoc): OpenLibraryRecord | null {
  if (typeof doc.key !== 'string' || !/^\/works\/OL[\dA-Z]+W$/.test(doc.key)) return null;
  const title = typeof doc.title === 'string' ? doc.title.trim() : '';
  if (!title) return null;
  const authors = Array.isArray(doc.author_name)
    ? doc.author_name
      .filter((a): a is string => typeof a === 'string')
      .map(a => a.trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(', ')
    : '';
  const year = typeof doc.first_publish_year === 'number' && Number.isFinite(doc.first_publish_year) && doc.first_publish_year > 0
    ? Math.trunc(doc.first_publish_year)
    : null;
  const languages = Array.isArray(doc.language)
    ? doc.language.filter((l): l is string => typeof l === 'string' && /^[a-z]{2,3}$/.test(l)).slice(0, 6)
    : [];
  return {
    provider: 'Open Library',
    providerId: doc.key,
    title: title.slice(0, 300),
    authors: authors.slice(0, 300),
    firstPublishYear: year,
    languages,
    url: `https://openlibrary.org${doc.key}`,
  };
}

// Only the status, how long the words were and how long it took: never the words themselves.
function logRequest(ip: string, status: number, queryLength: number, durationMs: number) {
  console.log(`[REQUEST] ${JSON.stringify({
    timestamp: new Date().toISOString(),
    function: 'open-library-search',
    ip,
    status,
    queryLength,
    durationMs,
  })}`);
}

function json(body: unknown, status: number, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra },
  });
}

serve(async (req) => {
  const startTime = Date.now();
  const clientIP = getClientIP(req);
  const userAgent = req.headers.get('user-agent') || '';

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const clientKey = req.headers.get('apikey');
  const expectedKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!clientKey || clientKey !== expectedKey) {
    logRequest(clientIP, 401, 0, Date.now() - startTime);
    return json({ error: 'Unauthorized' }, 401);
  }

  let queryLength = 0;
  try {
    if (SUSPICIOUS_USER_AGENTS.some(p => p.test(userAgent))) {
      logRequest(clientIP, 403, 0, Date.now() - startTime);
      return json({ error: 'Request blocked due to suspicious activity.' }, 403);
    }

    if (!checkRateLimit(clientIP)) {
      logRequest(clientIP, 429, 0, Date.now() - startTime);
      return json({ error: 'busy' }, 429, { 'Retry-After': '60' });
    }

    const body = await req.json().catch(() => null);
    const query = safeQuery((body as { query?: unknown } | null)?.query);
    if (!query) {
      logRequest(clientIP, 400, 0, Date.now() - startTime);
      return json({ error: 'rejected' }, 400);
    }
    queryLength = query.length;

    const pageRaw = (body as { page?: unknown } | null)?.page;
    const page = typeof pageRaw === 'number' && Number.isInteger(pageRaw) && pageRaw >= 1 && pageRaw <= MAX_PAGE ? pageRaw : 1;
    const limitRaw = (body as { limit?: unknown } | null)?.limit;
    const limit = typeof limitRaw === 'number' && Number.isInteger(limitRaw) && limitRaw >= 1 && limitRaw <= MAX_RESULTS ? limitRaw : DEFAULT_RESULTS;

    // One request per second for the whole service. The slot lives in the
    // database so it holds across every device and every copy of this function.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: claimed, error: claimError } = await admin.rpc('claim_open_library_slot');
    if (claimError) {
      console.error('Could not check the shared search slot:', claimError.message);
      logRequest(clientIP, 500, queryLength, Date.now() - startTime);
      return json({ error: 'unavailable' }, 500);
    }
    if (claimed !== true) {
      logRequest(clientIP, 429, queryLength, Date.now() - startTime);
      return json({ error: 'busy' }, 429, { 'Retry-After': '1' });
    }

    const url = new URL('https://openlibrary.org/search.json');
    url.searchParams.set('q', query);
    url.searchParams.set('fields', 'key,title,author_name,first_publish_year,language');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('page', String(page));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OPEN_LIBRARY_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { 'Accept': 'application/json', 'User-Agent': 'Clarity Reader' },
      });
    } catch (e) {
      clearTimeout(timer);
      const timedOut = e instanceof Error && e.name === 'AbortError';
      logRequest(clientIP, timedOut ? 504 : 502, queryLength, Date.now() - startTime);
      return json({ error: timedOut ? 'timeout' : 'unavailable' }, timedOut ? 504 : 502);
    }
    clearTimeout(timer);

    if (response.status === 429) {
      await response.body?.cancel();
      logRequest(clientIP, 429, queryLength, Date.now() - startTime);
      return json({ error: 'busy' }, 429, { 'Retry-After': '2' });
    }
    if (!response.ok) {
      await response.body?.cancel();
      logRequest(clientIP, 502, queryLength, Date.now() - startTime);
      return json({ error: 'unavailable' }, 502);
    }

    const payload = await response.json() as { docs?: unknown; numFound?: unknown };
    const docs = Array.isArray(payload?.docs) ? payload.docs as OpenLibraryDoc[] : [];
    const records = docs
      .map(toRecord)
      .filter((r): r is OpenLibraryRecord => r !== null)
      .slice(0, limit);
    const total = typeof payload?.numFound === 'number' && Number.isFinite(payload.numFound)
      ? Math.max(0, Math.trunc(payload.numFound))
      : records.length;

    logRequest(clientIP, 200, queryLength, Date.now() - startTime);
    return json({ results: records, total, page }, 200);
  } catch (error) {
    console.error('open-library-search error:', error instanceof Error ? error.message : error);
    logRequest(clientIP, 500, queryLength, Date.now() - startTime);
    return json({ error: 'unavailable' }, 500);
  }
});
