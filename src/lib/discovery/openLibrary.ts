/**
 * Open Library title search, run inside Clarity.
 *
 * The words typed go to Clarity's own server function, which holds one shared
 * slot for the whole service and only then asks Open Library. What comes back
 * is a list of pointers to openlibrary.org: no text, no permissions, and no
 * "Read in Clarity" action. Nothing is sent while typing.
 */
import { safeOutboundQuery } from '@/lib/catalog';
import { readFunctionError } from '@/lib/functionError';
import { languageName } from '@/lib/discovery/normalize';

export interface OpenLibraryRecord {
  provider: 'Open Library';
  /** Open Library's own work key, for example "/works/OL102749W". */
  providerId: string;
  title: string;
  authors: string;
  firstPublishYear: number | null;
  languages: string[];
  /** Always Open Library's own page for this exact work. */
  url: string;
}

export type OpenLibraryProblem = 'offline' | 'busy' | 'timeout' | 'rejected' | 'unavailable';

export class OpenLibraryError extends Error {
  constructor(public problem: OpenLibraryProblem) {
    super(problem);
    this.name = 'OpenLibraryError';
  }
}

export const OPEN_LIBRARY_PROBLEM_TEXT: Record<OpenLibraryProblem, string> = {
  offline: 'Open Library cannot be searched while you are offline. The list kept in this app still works.',
  busy: 'Only one Open Library search runs at a time for everyone using Clarity. Try again in a moment.',
  timeout: 'Open Library took too long to answer, so the search was stopped. Try again in a moment.',
  rejected: 'That search looks like a passage, file name or link, so it will not be sent.',
  unavailable: 'Open Library could not be reached. Try again in a moment.',
};

export const OPEN_LIBRARY_TIMEOUT_MS = 12000;
export const OPEN_LIBRARY_PAGE_SIZE = 10;

export interface OpenLibrarySearch {
  total: number;
  records: OpenLibraryRecord[];
  page: number;
}

export type OpenLibraryCall = (body: { query: string; page: number; limit: number }) => Promise<unknown>;

/** The server function's own failure words, read from the real response body. */
const callServer: OpenLibraryCall = async (body) => {
  const { supabase } = await import('@/integrations/supabase/client');
  const { data, error } = await supabase.functions.invoke('open-library-search', { body });
  if (error) {
    const { status } = await readFunctionError(error);
    if (status === 429) throw new OpenLibraryError('busy');
    if (status === 400) throw new OpenLibraryError('rejected');
    if (status === 504) throw new OpenLibraryError('timeout');
    throw new OpenLibraryError('unavailable');
  }
  return data;
};

/** A readable language name, or nothing when the code is one we cannot name. */
export function openLibraryLanguage(code: string): string | null {
  if (code === 'und') return null;
  const name = languageName(code);
  return name === code ? null : name;
}

/** Keeps only well-formed pointers; anything else is dropped rather than shown. */
export function parseOpenLibraryResponse(raw: unknown): OpenLibrarySearch {
  const body = raw as { results?: unknown; total?: unknown; page?: unknown } | null;
  const rows = Array.isArray(body?.results) ? body.results : [];
  const records = rows
    .map((row) => {
      const r = row as Partial<OpenLibraryRecord> | null;
      if (!r || typeof r.providerId !== 'string' || !/^\/works\/OL[\dA-Z]+W$/.test(r.providerId)) return null;
      if (typeof r.title !== 'string' || !r.title.trim()) return null;
      return {
        provider: 'Open Library' as const,
        providerId: r.providerId,
        title: r.title.trim().slice(0, 300),
        authors: typeof r.authors === 'string' ? r.authors.slice(0, 300) : '',
        firstPublishYear: typeof r.firstPublishYear === 'number' && Number.isFinite(r.firstPublishYear) && r.firstPublishYear > 0
          ? Math.trunc(r.firstPublishYear)
          : null,
        languages: Array.isArray(r.languages)
          ? r.languages.filter((l): l is string => typeof l === 'string').slice(0, 6)
          : [],
        url: `https://openlibrary.org${r.providerId}`,
      };
    })
    .filter((r): r is OpenLibraryRecord => r !== null);
  const total = typeof body?.total === 'number' && Number.isFinite(body.total) ? Math.max(0, Math.trunc(body.total)) : records.length;
  const page = typeof body?.page === 'number' && Number.isInteger(body.page) && body.page >= 1 ? body.page : 1;
  return { total, records, page };
}

export interface OpenLibraryOptions {
  page?: number;
  limit?: number;
  timeoutMs?: number;
  call?: OpenLibraryCall;
  isOnline?: () => boolean;
}

/**
 * Search Open Library through Clarity's server function. Always settles within
 * `timeoutMs`, and fails with an OpenLibraryError that says why.
 */
export async function searchOpenLibrary(query: string, options: OpenLibraryOptions = {}): Promise<OpenLibrarySearch> {
  const {
    page = 1,
    limit = OPEN_LIBRARY_PAGE_SIZE,
    timeoutMs = OPEN_LIBRARY_TIMEOUT_MS,
    call = callServer,
    isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false,
  } = options;

  if (!isOnline()) throw new OpenLibraryError('offline');
  const safe = safeOutboundQuery(query);
  if (!safe) throw new OpenLibraryError('rejected');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OpenLibraryError('timeout')), timeoutMs);
  });
  try {
    const raw = await Promise.race([call({ query: safe, page, limit }), deadline]);
    return parseOpenLibraryResponse(raw);
  } catch (e) {
    if (e instanceof OpenLibraryError) throw e;
    throw new OpenLibraryError(isOnline() ? 'unavailable' : 'offline');
  } finally {
    clearTimeout(timer);
  }
}

export const openLibraryProblemText = (err: unknown) =>
  OPEN_LIBRARY_PROBLEM_TEXT[err instanceof OpenLibraryError ? err.problem : 'unavailable'];
