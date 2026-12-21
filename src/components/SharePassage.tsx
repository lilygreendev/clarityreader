import { useEffect, useState } from 'react';
import { Copy, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EditionParagraph, EditionRecord } from '@/lib/catalog';
import { PASSAGE_PROBLEM_TEXT, buildPassageLink } from '@/lib/passage';

interface SharePassageProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  edition: EditionRecord;
  paragraphs: EditionParagraph[];
  initialRange?: { fromIndex: number; toIndex: number } | null;
  onPrint: (range: { fromIndex: number; toIndex: number }) => void;
}

const opening = (text: string) => (text.length > 44 ? `${text.slice(0, 44).trimEnd()}…` : text);

/** Builds a link from an approved edition's ID and two paragraph IDs. No text or notes go into the link. */
export function SharePassage({ open, onOpenChange, edition, paragraphs, initialRange, onPrint }: SharePassageProps) {
  const [fromIndex, setFromIndex] = useState(0);
  const [toIndex, setToIndex] = useState(0);
  useEffect(() => {
    if (!open) return;
    setFromIndex(initialRange?.fromIndex ?? 0);
    setToIndex(initialRange?.toIndex ?? initialRange?.fromIndex ?? 0);
  }, [open]);

  const from = paragraphs[fromIndex];
  const to = paragraphs[toIndex];
  const link = from && to
    ? buildPassageLink({ editionId: edition.editionId, from: from.id, to: to.id, origin: window.location.origin })
    : ({ ok: false, problem: 'bad-paragraph' } as const);
  const rangeLabel = fromIndex === toIndex ? `Paragraph ${fromIndex + 1}` : `Paragraphs ${fromIndex + 1} to ${toIndex + 1}`;

  const copy = async () => {
    if (link.ok === false) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Select the link and copy it yourself.');
    }
  };

  const picker = (id: string, label: string, value: number, onChange: (i: number) => void) => (
    <div className="flex-1 space-y-1 min-w-0">
      <label id={id} className="text-sm font-medium">{label}</label>
      <Select value={String(value)} onValueChange={v => onChange(Number(v))}>
        <SelectTrigger aria-labelledby={id} className="h-11"><SelectValue /></SelectTrigger>
        <SelectContent>
          {paragraphs.map((p, i) => <SelectItem key={p.id} value={String(i)}>{i + 1}. {opening(p.text)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[calc(100vw-1rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Share passage</DialogTitle>
          <DialogDescription>
            The link names this edition and the paragraphs you pick. It holds no text, notes or translations, and nothing is uploaded.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col sm:flex-row gap-3">
          {picker('share-from-label', 'Start paragraph', fromIndex, setFromIndex)}
          {picker('share-to-label', 'End paragraph', toIndex, setToIndex)}
        </div>

        {link.ok === false ? (
          <p role="alert" className="text-sm rounded-md border border-destructive/50 bg-destructive/10 p-3">
            {link.problem === 'reversed' ? 'The end paragraph comes before the start. Pick an end at or after the start.' : PASSAGE_PROBLEM_TEXT[link.problem]}
          </p>
        ) : (
          <>
            <section aria-labelledby="share-range" className="space-y-2">
              <h3 id="share-range" className="font-semibold text-sm">{rangeLabel} of {edition.title}</h3>
              <ol className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm max-h-56 overflow-y-auto">
                {paragraphs.slice(fromIndex, toIndex + 1).map((p, i) => (
                  <li key={p.id} className="flex gap-2">
                    <span className="text-muted-foreground shrink-0 tabular-nums">{fromIndex + i + 1}.</span>
                    <span className="whitespace-pre-wrap">{p.text}</span>
                  </li>
                ))}
              </ol>
              <p className="text-sm text-muted-foreground">{edition.author} · {edition.provider} · Edition {edition.editionId}</p>
            </section>

            <div className="space-y-1">
              <label htmlFor="share-link" className="text-sm font-medium">Link</label>
              <input id="share-link" readOnly value={link.url} onFocus={e => e.currentTarget.select()}
                className="w-full h-11 rounded-md border border-input bg-background px-3 text-sm" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" onClick={copy}><Copy aria-hidden="true" className="w-4 h-4 mr-1.5" />Copy link</Button>
              <Button variant="outline" className="min-h-11" onClick={() => onPrint({ fromIndex, toIndex })}>
                <Printer aria-hidden="true" className="w-4 h-4 mr-1.5" />Print these paragraphs
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
