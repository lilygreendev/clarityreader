import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ExternalLink, FolderOpen, Loader2, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  BOOKSHARE_URL, EditionRecord, canReadInClarity, catalogLanguages, effectivePermissions,
  safeOutboundQuery, searchCatalog, webSearchUrl, worldCatUrl,
} from '@/lib/catalog';
import {
  DISCOVERY_PROBLEM_TEXT, DiscoveryError, DiscoveryProblem, DiscoveryRecord, loadDiscoveryMeta, searchGutenberg,
} from '@/lib/discovery/gutenbergIndex';
import type { IndexMeta } from '@/lib/discovery/gutenbergImport';
import {
  OPEN_LIBRARY_PROBLEM_TEXT, OpenLibraryError, OpenLibraryProblem, OpenLibraryRecord,
  openLibraryLanguage, searchOpenLibrary,
} from '@/lib/discovery/openLibrary';
import { languageName } from '@/lib/discovery/normalize';
import { gutenbergDiscoveryOn } from '@/lib/discovery/sources';

interface FindBookProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRead: (editionId: string) => void;
  onOpenOwnFile: () => void;
}

const PERMISSION_LABELS: [keyof ReturnType<typeof effectivePermissions>, string][] = [
  ['display', 'Display in Clarity'],
  ['adaptation', 'Adaptation (simplify, translate, read aloud)'],
  ['redistribution', 'Redistribution (shared links)'],
  ['offlineStorage', 'Offline storage'],
  ['downloadableFormats', 'Downloadable formats'],
];
const PERMISSION_TEXT = { allowed: 'Allowed', denied: 'Not allowed', unknown: 'Not reviewed' };

function OutLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm" className="min-h-11 h-auto py-2 whitespace-normal text-left">
      <a href={href} target="_blank" rel="noopener noreferrer">
        <ExternalLink aria-hidden="true" className="w-4 h-4 mr-1.5 shrink-0" />
        <span>{children}<span className="sr-only"> (opens in a new tab)</span></span>
      </a>
    </Button>
  );
}

function EditionCard({ record, onRead }: { record: EditionRecord; onRead: (id: string) => void }) {
  const readable = canReadInClarity(record);
  const permissions = effectivePermissions(record);
  const notChecked = 'Not reviewed';
  return (
    <li className="rounded-lg border border-border bg-card p-3 space-y-2" data-edition-id={record.editionId}>
      <div>
        <h4 className="font-semibold text-base">{record.title}</h4>
        <p className="text-sm text-muted-foreground">
          {record.author} · {record.languageName}
          {record.translator ? ` · Translated by ${record.translator}` : ''}
        </p>
        {record.notice && <p className="text-sm mt-1">{record.notice}</p>}
        {!readable && (
          <p className="text-sm mt-1">Not stored in Clarity. Opens on the provider’s own site.</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {readable ? (
          <Button size="sm" className="min-h-11" onClick={() => onRead(record.editionId)}>
            <BookOpen aria-hidden="true" className="w-4 h-4 mr-1.5" />
            Read in Clarity<span className="sr-only">: {record.title}</span>
          </Button>
        ) : (
          <>
            {record.sourceUrl && <OutLink href={record.sourceUrl}>View at {record.provider}<span className="sr-only">: {record.title}</span></OutLink>}
            <OutLink href={worldCatUrl(`${record.title} ${record.author}`)}>Check a library<span className="sr-only">: {record.title}</span></OutLink>
          </>
        )}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer py-2 text-muted-foreground hover:text-foreground">Source and rights</summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 pt-1">
          <dt className="text-muted-foreground">Provider</dt><dd>{record.provider}</dd>
          <dt className="text-muted-foreground">Source</dt>
          <dd className="break-all">
            {record.sourceUrl
              ? <a className="underline" href={record.sourceUrl} target="_blank" rel="noopener noreferrer">{record.sourceUrl}</a>
              : 'Included with this app'}
          </dd>
          <dt className="text-muted-foreground">Edition</dt><dd className="break-all">{record.editionId}, revision {record.revision}</dd>
          <dt className="text-muted-foreground">ISBN</dt><dd>{record.isbns.length ? record.isbns.join(', ') : 'None recorded'}</dd>
          <dt className="text-muted-foreground">Rights evidence</dt><dd>{record.rightsEvidence ?? notChecked}</dd>
          <dt className="text-muted-foreground">Where it applies</dt><dd>{record.geographicScope ?? notChecked}</dd>
          <dt className="text-muted-foreground">Reviewed on</dt><dd>{record.reviewDate ?? notChecked}</dd>
          {PERMISSION_LABELS.map(([key, label]) => (
            <div key={key} className="contents">
              <dt className="text-muted-foreground">{label}</dt><dd>{PERMISSION_TEXT[permissions[key]]}</dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  );
}

/** A pointer to another site. It has no "Read in Clarity" action and no rights fields to fill in. */
function DiscoveryCard({ record }: { record: DiscoveryRecord }) {
  return (
    <li className="rounded-lg border border-border bg-card p-3 space-y-2" data-provider-id={`gutenberg-${record.providerId}`}>
      <div>
        <h4 className="font-semibold text-base break-words">{record.title}</h4>
        {record.subtitle && <p className="text-sm break-words">{record.subtitle}</p>}
        <p className="text-sm text-muted-foreground break-words">
          {record.authors || 'Author not recorded'} · {record.languages.map(languageName).join(', ')}
          {record.translator ? ` · Translated by ${record.translator}` : ''}
        </p>
        <p className="text-sm text-muted-foreground">
          Project Gutenberg eBook #{record.providerId}
          {record.addedYear ? ` · added to Project Gutenberg in ${record.addedYear}` : ''}
        </p>
        <p className="text-sm mt-1">Not stored in Clarity. Opens on Project Gutenberg’s own site.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <OutLink href={record.url}>View at Project Gutenberg<span className="sr-only">: {record.title}, eBook #{record.providerId}</span></OutLink>
        <OutLink href={worldCatUrl(`${record.title} ${record.authors}`)}>Check a library<span className="sr-only">: {record.title}</span></OutLink>
      </div>
    </li>
  );
}

/** A pointer to Open Library. It has no "Read in Clarity" action and no rights fields to fill in. */
function OpenLibraryCard({ record }: { record: OpenLibraryRecord }) {
  const languages = record.languages.map(openLibraryLanguage).filter((l): l is string => l !== null);
  return (
    <li className="rounded-lg border border-border bg-card p-3 space-y-2" data-provider-id={`openlibrary-${record.providerId}`}>
      <div>
        <h4 className="font-semibold text-base break-words">{record.title}</h4>
        <p className="text-sm text-muted-foreground break-words">
          {record.authors || 'Author not recorded'}
          {record.firstPublishYear ? ` · first published ${record.firstPublishYear}` : ''}
          {languages.length ? ` · ${languages.join(', ')}` : ''}
        </p>
        <p className="text-sm mt-1">Not stored in Clarity. Opens on Open Library’s own site.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <OutLink href={record.url}>View at Open Library<span className="sr-only">: {record.title}</span></OutLink>
        <OutLink href={worldCatUrl(`${record.title} ${record.authors}`)}>Check a library<span className="sr-only">: {record.title}</span></OutLink>
      </div>
    </li>
  );
}

type Discovery =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; problem: DiscoveryProblem }
  | { status: 'done'; total: number; records: DiscoveryRecord[]; importedAt: string; loadingMore?: boolean };

const PAGE = 20;
const NOT_CONFIRMED = 'We couldn’t confirm a copy. Try another title, author or ISBN.';

type OpenLibraryState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; problem: OpenLibraryProblem }
  | { status: 'done'; total: number; records: OpenLibraryRecord[]; page: number; loadingMore?: boolean };

export function FindBook({ open, onOpenChange, onRead, onOpenOwnFile }: FindBookProps) {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('all');
  const [discovery, setDiscovery] = useState<Discovery>({ status: 'idle' });
  const [openLibrary, setOpenLibrary] = useState<OpenLibraryState>({ status: 'idle' });
  const [meta, setMeta] = useState<IndexMeta | null>(null);
  const run = useRef(0);
  const olRun = useRef(0);
  const discoveryOn = useMemo(() => open && gutenbergDiscoveryOn(), [open]);
  const results = useMemo(() => searchCatalog(query, language), [query, language]);
  const ready = results.filter(canReadInClarity);
  const elsewhere = results.filter(r => !canReadInClarity(r));
  const typed = query.trim();
  const safeQuery = safeOutboundQuery(query);
  const webUrl = webSearchUrl(query);

  const languages = useMemo(() => {
    const seen = new Map(catalogLanguages().map(l => [l.code, l.name]));
    if (meta) Object.keys(meta.languages).slice(0, 12).forEach(code => { if (!seen.has(code)) seen.set(code, languageName(code)); });
    return [...seen].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [meta]);

  // The list's size and date, fetched only once the finder is open. Nothing typed is involved.
  useEffect(() => {
    if (!discoveryOn) return;
    let live = true;
    loadDiscoveryMeta().then(m => { if (live) setMeta(m); }).catch(() => undefined);
    return () => { live = false; };
  }, [discoveryOn]);

  // Results belong to the words and language they were searched with.
  useEffect(() => {
    run.current++;
    olRun.current++;
    setDiscovery({ status: 'idle' });
    setOpenLibrary({ status: 'idle' });
  }, [query, language, open]);

  const searchOtherSources = async (more = false) => {
    if (!discoveryOn || !typed) return;
    const mine = ++run.current;
    const shown = more && discovery.status === 'done' ? discovery.records : [];
    setDiscovery(more && discovery.status === 'done' ? { ...discovery, loadingMore: true } : { status: 'loading' });
    try {
      const found = await searchGutenberg(query, { language, offset: shown.length, limit: PAGE });
      if (mine === run.current) setDiscovery({ status: 'done', total: found.total, records: [...shown, ...found.records], importedAt: found.importedAt });
    } catch (e) {
      if (mine === run.current) setDiscovery({ status: 'error', problem: e instanceof DiscoveryError ? e.problem : 'unavailable' });
    }
  };

  const otherCount = discovery.status === 'done' ? discovery.total : 0;
  const searchedOthers = discovery.status === 'done';

  // A deliberate action: nothing reaches Open Library until the reader presses the button.
  const searchOpenLibraryAction = async (more = false) => {
    if (!typed) return;
    const mine = ++olRun.current;
    const previous = openLibrary.status === 'done' ? openLibrary : null;
    const shown = more && previous ? previous.records : [];
    const page = more && previous ? previous.page + 1 : 1;
    setOpenLibrary(more && previous ? { ...previous, loadingMore: true } : { status: 'loading' });
    try {
      const found = await searchOpenLibrary(query, { page });
      if (mine === olRun.current) {
        setOpenLibrary({ status: 'done', total: found.total, records: [...shown, ...found.records], page: found.page });
      }
    } catch (e) {
      if (mine === olRun.current) setOpenLibrary({ status: 'error', problem: e instanceof OpenLibraryError ? e.problem : 'unavailable' });
    }
  };
  let status: string;
  if (results.length > 0) status = `${results.length} ${results.length === 1 ? 'title' : 'titles'}${otherCount ? ` in this app, ${otherCount} in other sources` : ''}`;
  else if (!typed) status = 'No titles in this language.';
  else if (discovery.status === 'loading') status = 'Searching other sources…';
  else if (otherCount) status = `No match in the list kept in this app. ${otherCount} in other sources.`;
  else if (discoveryOn && !searchedOthers && discovery.status !== 'error') status = 'No match in the list kept in this app. Choose “Search other sources” to look further.';
  else status = NOT_CONFIRMED;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[calc(100vw-1rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Find a book</DialogTitle>
          <DialogDescription>
            Searches lists kept inside this app. What you type stays on this device unless you choose a link that says otherwise.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col sm:flex-row sm:items-end gap-3" onSubmit={e => { e.preventDefault(); void searchOtherSources(); }}>
          <div className="flex-1 space-y-1">
            <label htmlFor="catalog-search" className="text-sm font-medium">Title, author or ISBN</label>
            <Input id="catalog-search" type="search" autoComplete="off" maxLength={100} value={query}
              onChange={e => setQuery(e.target.value)} className="h-11 text-base" />
          </div>
          <div className="space-y-1 sm:w-44">
            <label id="catalog-language-label" className="text-sm font-medium">Language</label>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger aria-labelledby="catalog-language-label" className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All languages</SelectItem>
                {languages.map(l => <SelectItem key={l.code} value={l.code}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {discoveryOn && (
            <Button type="submit" variant="outline" className="min-h-11" disabled={!typed || discovery.status === 'loading'}>
              {discovery.status === 'loading'
                ? <Loader2 aria-hidden="true" className="w-4 h-4 mr-1.5 animate-spin" />
                : <Search aria-hidden="true" className="w-4 h-4 mr-1.5" />}
              Search other sources
            </Button>
          )}
        </form>

        <p role="status" className="text-sm text-muted-foreground">{status}</p>

        {ready.length > 0 && (
          <section aria-labelledby="catalog-ready" className="space-y-2">
            <h3 id="catalog-ready" className="font-semibold text-sm">Ready in Clarity</h3>
            <ul className="space-y-2">{ready.map(r => <EditionCard key={r.editionId} record={r} onRead={onRead} />)}</ul>
          </section>
        )}

        <section aria-labelledby="catalog-elsewhere" className="space-y-2">
          <h3 id="catalog-elsewhere" className="font-semibold text-sm">Other sources</h3>
          {elsewhere.length > 0 && (
            <ul className="space-y-2">{elsewhere.map(r => <EditionCard key={r.editionId} record={r} onRead={onRead} />)}</ul>
          )}
          {discoveryOn && discovery.status === 'idle' && (
            <p className="text-sm text-muted-foreground">
              “Search other sources” also looks through a list of Project Gutenberg titles
              {meta ? ` (${meta.records.toLocaleString('en')} titles, list dated ${meta.importedAt})` : ''}. The search runs on this device. Those titles open on gutenberg.org, not in Clarity.
            </p>
          )}
          {discovery.status === 'error' && (
            <div role="alert" className="text-sm space-y-2">
              <p>{DISCOVERY_PROBLEM_TEXT[discovery.problem]}</p>
              <Button variant="outline" size="sm" className="min-h-11" onClick={() => void searchOtherSources()}>Try again</Button>
            </div>
          )}
          {discovery.status === 'done' && discovery.total === 0 && (
            <p className="text-sm">No title in the Project Gutenberg list (dated {discovery.importedAt}) matches these words. That list is not complete, so this does not mean no copy exists.</p>
          )}
          {discovery.status === 'done' && discovery.total > 0 && (
            <>
              <p className="text-sm text-muted-foreground">
                From Project Gutenberg’s catalog list dated {discovery.importedAt}. Each eBook number is a separate edition. Clarity does not hold their text and has not reviewed them.
              </p>
              <ul className="space-y-2" aria-label="Project Gutenberg titles">
                {discovery.records.map(r => <DiscoveryCard key={r.providerId} record={r} />)}
              </ul>
              {discovery.total > discovery.records.length && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Showing {discovery.records.length} of {discovery.total.toLocaleString('en')}. Add the author’s name to narrow the list.
                  </p>
                  <Button variant="outline" size="sm" className="min-h-11" disabled={discovery.loadingMore} onClick={() => void searchOtherSources(true)}>
                    Show more
                  </Button>
                </div>
              )}
            </>
          )}

          <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3" data-open-library>
            <h4 className="font-semibold text-sm">Open Library</h4>
            <p className="text-sm text-muted-foreground">
              “Search Open Library” sends only the title, author or ISBN you typed{safeQuery ? `: “${safeQuery}”` : ''} to Clarity’s own server, which then asks Open Library. Nothing else from Clarity is sent.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11"
              disabled={!typed || openLibrary.status === 'loading'}
              onClick={() => void searchOpenLibraryAction()}
            >
              {openLibrary.status === 'loading'
                ? <Loader2 aria-hidden="true" className="w-4 h-4 mr-1.5 animate-spin" />
                : <Search aria-hidden="true" className="w-4 h-4 mr-1.5" />}
              Search Open Library
            </Button>
            {openLibrary.status === 'error' && (
              <div role="alert" className="text-sm space-y-2">
                <p>{OPEN_LIBRARY_PROBLEM_TEXT[openLibrary.problem]}</p>
                <Button variant="outline" size="sm" className="min-h-11" onClick={() => void searchOpenLibraryAction()}>Try again</Button>
              </div>
            )}
            {openLibrary.status === 'done' && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {openLibrary.total === 0
                    ? 'Open Library has no title matching these words. That does not mean no copy exists.'
                    : `${openLibrary.total.toLocaleString('en')} ${openLibrary.total === 1 ? 'title' : 'titles'} at Open Library, showing ${openLibrary.records.length}. Clarity has not checked them and does not hold their text.`}
                </p>
                <ul className="space-y-2" aria-label="Open Library titles">
                  {openLibrary.records.map(r => <OpenLibraryCard key={r.providerId} record={r} />)}
                </ul>
                {openLibrary.total > openLibrary.records.length && (
                  <Button variant="outline" size="sm" className="min-h-11" disabled={openLibrary.loadingMore} onClick={() => void searchOpenLibraryAction(true)}>
                    Show more
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="catalog-more" className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
          <h3 id="catalog-more" className="font-semibold text-sm">
            {results.length === 0 && !otherCount ? 'Other ways to get this book' : 'Looking for something else?'}
          </h3>
          {typed && !safeQuery && (
            <p className="text-sm">Your search looks like a passage, file name or link, so it will not be sent. These links open each site’s front page.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <OutLink href={worldCatUrl(safeQuery)}>Check a library</OutLink>
            <OutLink href={BOOKSHARE_URL}>Accessible editions</OutLink>
            {webUrl && <OutLink href={webUrl}>Search the web (external, unverified)</OutLink>}
            <Button variant="outline" size="sm" className="min-h-11" onClick={onOpenOwnFile}>
              <FolderOpen aria-hidden="true" className="w-4 h-4 mr-1.5" />
              Open my own file
            </Button>
          </div>
          <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-1">
            <li>“Check a library” opens WorldCat{safeQuery ? ` and sends the title “${safeQuery}”` : ''}. It lists libraries that hold a title; it cannot tell you whether a copy is free to borrow.</li>
            <li>“Accessible editions” opens Bookshare, which explains who can use its accessible books. Nothing you typed is sent.</li>
            {webUrl && <li>“Search the web” leaves Clarity for DuckDuckGo and sends only “{safeQuery}”. Web results are not checked by anyone, and finding a copy there does not show that it is legal to use.</li>}
          </ul>
        </section>

        <div>
          <Button variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)}>
            <ArrowLeft aria-hidden="true" className="w-4 h-4 mr-1.5" />
            Back to my text
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
