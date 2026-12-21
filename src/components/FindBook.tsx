import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ExternalLink, FolderOpen } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  BOOKSHARE_ELIGIBILITY_URL, EditionRecord, canReadInClarity, catalogLanguages, effectivePermissions,
  openLibraryUrl, safeOutboundQuery, searchCatalog, worldCatUrl,
} from '@/lib/catalog';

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

export function FindBook({ open, onOpenChange, onRead, onOpenOwnFile }: FindBookProps) {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('all');
  const languages = useMemo(() => catalogLanguages(), []);
  const results = useMemo(() => searchCatalog(query, language), [query, language]);
  const ready = results.filter(canReadInClarity);
  const elsewhere = results.filter(r => !canReadInClarity(r));
  const typed = query.trim();
  const safeQuery = safeOutboundQuery(query);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[calc(100vw-1rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Find a book</DialogTitle>
          <DialogDescription>
            Searches a small list kept inside this app. What you type stays on this device unless you choose a link that says otherwise.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col sm:flex-row gap-3">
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
        </div>

        <p role="status" className="text-sm text-muted-foreground">
          {results.length === 0
            ? (typed ? `No match in this list for “${typed}”.` : 'No titles in this language.')
            : `${results.length} ${results.length === 1 ? 'title' : 'titles'}`}
        </p>

        {ready.length > 0 && (
          <section aria-labelledby="catalog-ready" className="space-y-2">
            <h3 id="catalog-ready" className="font-semibold text-sm">Ready to read</h3>
            <ul className="space-y-2">{ready.map(r => <EditionCard key={r.editionId} record={r} onRead={onRead} />)}</ul>
          </section>
        )}

        {elsewhere.length > 0 && (
          <section aria-labelledby="catalog-elsewhere" className="space-y-2">
            <h3 id="catalog-elsewhere" className="font-semibold text-sm">On other sites</h3>
            <ul className="space-y-2">{elsewhere.map(r => <EditionCard key={r.editionId} record={r} onRead={onRead} />)}</ul>
          </section>
        )}

        <section aria-labelledby="catalog-more" className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
          <h3 id="catalog-more" className="font-semibold text-sm">
            {results.length === 0 ? 'Other ways to get this book' : 'Looking for something else?'}
          </h3>
          {typed && !safeQuery && (
            <p className="text-sm">Your search looks like a passage, file name or link, so it will not be sent. These links open each site’s front page.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <OutLink href={worldCatUrl(safeQuery)}>Check a library</OutLink>
            <OutLink href={BOOKSHARE_ELIGIBILITY_URL}>Accessible editions</OutLink>
            <OutLink href={openLibraryUrl(safeQuery)}>Search Open Library</OutLink>
            <Button variant="outline" size="sm" className="min-h-11" onClick={onOpenOwnFile}>
              <FolderOpen aria-hidden="true" className="w-4 h-4 mr-1.5" />
              Open my own file
            </Button>
          </div>
          <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-1">
            <li>“Check a library” opens WorldCat{safeQuery ? ` and sends the title “${safeQuery}”` : ''}. It lists libraries that hold a title; it cannot tell you whether a copy is free to borrow.</li>
            <li>“Accessible editions” opens Bookshare’s page on who qualifies. Bookshare serves people with a reading barrier such as dyslexia, low vision or a physical disability, and membership needs proof of eligibility.</li>
            <li>“Search Open Library” is optional{safeQuery ? ` and sends the title “${safeQuery}” to openlibrary.org` : ''}.</li>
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
