import { memo, useMemo, useState } from 'react';
import { ReadingStats } from '@/hooks/useReadingStats';
import { localDay, readableDay, lastDays, daySeries, summarizeSeries, formatDuration, DayValue, MAX_WORDS_PER_MINUTE } from '@/lib/readingMetrics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface ReadingStatsPanelProps {
  stats: ReadingStats;
  onReset: () => void;
}

const GOAL_STORAGE_KEY = 'clearread-reading-goal';

const readGoal = () => {
  if (typeof window === 'undefined') return null;
  const goal = parseInt(localStorage.getItem(GOAL_STORAGE_KEY) || '', 10);
  return goal > 0 ? goal : null;
};

function Figure({ label, value, note, testId }: { label: string; value: string; note?: string; testId: string }) {
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-sm">{label}</dt>
        <dd className="text-base font-semibold tabular-nums text-right" data-testid={testId}>{value}</dd>
      </div>
      {note && <p className="text-sm text-muted-foreground mt-0.5">{note}</p>}
    </div>
  );
}

/** A chart whose every value is written out, so nothing depends on hover or on seeing the bars. */
function DayChart({ title, series, unit, testId }: { title: string; series: DayValue[]; unit: string; testId: string }) {
  const max = Math.max(1, ...series.map(d => d.value || 0));
  const empty = !series.some(d => (d.value || 0) > 0);
  return (
    <div className="py-2" data-testid={testId}>
      <h4 className="text-sm font-medium">{title}</h4>
      <p className="text-sm text-muted-foreground" data-testid={`${testId}-summary`}>{summarizeSeries(series, unit)}</p>
      {!empty && (
        <ol className="mt-2 space-y-1.5">
          {series.map(d => (
            <li key={d.day} className="grid grid-cols-[6.25rem_1fr_auto] items-center gap-2 text-sm">
              <span>{d.label}</span>
              <span aria-hidden="true" className="h-2.5 rounded-full bg-secondary border border-border overflow-hidden">
                <span className="block h-full bg-foreground/70" style={{ width: `${((d.value || 0) / max) * 100}%` }} />
              </span>
              <span className="tabular-nums text-right min-w-[2.5rem]">
                {d.value === null ? <span className="text-muted-foreground">Not recorded</span> : d.value.toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export const ReadingStatsPanel = memo(function ReadingStatsPanel({ stats, onReset }: ReadingStatsPanelProps) {
  const [dailyGoal, setDailyGoal] = useState<number | null>(readGoal);
  const [goalInput, setGoalInput] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);

  const today = localDay();
  const readDaily = stats.encounteredDaily || {};
  const todayRead = readDaily[today] || 0;
  const todaySaved = stats.dailyStats.find(d => d.date === today)?.wordsAdded || 0;

  const { readSeries, savedSeries, weekRead, weekSaved } = useMemo(() => {
    const days = lastDays(7);
    const firstRead = Object.keys(readDaily).sort()[0] || null;
    const savedByDay: Record<string, number> = {};
    for (const d of stats.dailyStats) savedByDay[d.date] = d.wordsAdded || 0;
    const firstSaved = stats.dailyStats.map(d => d.date).sort()[0] || null;
    const read = daySeries(days, readDaily, firstRead);
    const saved = daySeries(days, savedByDay, firstSaved);
    const sum = (series: DayValue[]) => series.reduce((total, d) => total + (d.value || 0), 0);
    return { readSeries: read, savedSeries: saved, weekRead: sum(read), weekSaved: sum(saved) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.encounteredDaily, stats.dailyStats, today]);

  // Records made by the earlier counting method. Shown as they were stored; never merged into the new figures.
  const earlierDays = stats.dailyStats.filter(d => d.wordsRead > 0 || d.timeSpentMinutes > 0);
  const hasEarlier = stats.totalWordsRead > 0 || stats.totalTimeMinutes > 0 || earlierDays.length > 0;
  const activeSeconds = stats.activeSeconds ?? (hasEarlier ? undefined : 0);

  const saveGoal = () => {
    const goal = parseInt(goalInput, 10);
    if (!(goal > 0)) return;
    localStorage.setItem(GOAL_STORAGE_KEY, String(goal));
    setDailyGoal(goal);
    setEditingGoal(false);
  };
  const removeGoal = () => {
    localStorage.removeItem(GOAL_STORAGE_KEY);
    setDailyGoal(null);
    setEditingGoal(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-semibold text-base">Reading statistics</h3>
        <p className="text-sm text-muted-foreground">Kept in this browser only. Each figure says which period it covers.</p>
      </div>

      <section aria-labelledby="stats-today">
        <h4 id="stats-today" className="text-sm font-semibold border-b border-border pb-1">Today · {readableDay(today)}</h4>
        <dl className="divide-y divide-border">
          <Figure label="Estimated words read" value={todayRead.toLocaleString()} testId="today-read" />
          <Figure label="Words saved" value={todaySaved.toLocaleString()} testId="today-saved" />
          <Figure label="Reading time" value="Not recorded" testId="today-time" note="Time is kept as one all-time total, not per day." />
        </dl>

        <div className="pt-2" data-testid="goal">
          {editingGoal ? (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); saveGoal(); }}>
              <Label htmlFor="goal-input">Daily goal, in estimated words read</Label>
              <div className="flex flex-wrap gap-2">
                <Input id="goal-input" type="number" inputMode="numeric" min={1} value={goalInput} onChange={(e) => setGoalInput(e.target.value)} className="w-28" autoFocus />
                <Button type="submit" size="sm" disabled={!(parseInt(goalInput, 10) > 0)}>Save goal</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditingGoal(false)}>Cancel</Button>
              </div>
            </form>
          ) : dailyGoal ? (
            <div className="space-y-1.5">
              <p className="text-sm" data-testid="goal-text">
                Daily goal: {todayRead.toLocaleString()} of {dailyGoal.toLocaleString()} estimated words read today
                {todayRead >= dailyGoal ? ' — reached' : ''}
              </p>
              <Progress value={Math.min(100, (todayRead / dailyGoal) * 100)} className="h-2.5 border border-border" aria-label={`Daily goal: ${todayRead} of ${dailyGoal} estimated words read today`} />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { setGoalInput(String(dailyGoal)); setEditingGoal(true); }}>Change goal</Button>
                <Button size="sm" variant="ghost" onClick={removeGoal}>Remove goal</Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">No daily goal. A goal is optional.</p>
              <Button size="sm" variant="outline" onClick={() => { setGoalInput('500'); setEditingGoal(true); }}>Set a goal</Button>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="stats-week">
        <h4 id="stats-week" className="text-sm font-semibold border-b border-border pb-1">Last 7 days · {readSeries[0].label} to {readSeries[6].label}</h4>
        <dl className="divide-y divide-border">
          <Figure label="Estimated words read" value={weekRead.toLocaleString()} testId="week-read" />
          <Figure label="Words saved" value={weekSaved.toLocaleString()} testId="week-saved" />
        </dl>
        <DayChart title="Estimated words read, by day" series={readSeries} unit="Estimated words read" testId="chart-read" />
        <DayChart title="Words saved, by day" series={savedSeries} unit="Words saved" testId="chart-saved" />
      </section>

      <section aria-labelledby="stats-all">
        <h4 id="stats-all" className="text-sm font-semibold border-b border-border pb-1">All time · in this browser</h4>
        <dl className="divide-y divide-border">
          <Figure label="Estimated words read" value={(stats.encounteredWords || 0).toLocaleString()} testId="all-read" />
          <Figure label="Active reading time" value={formatDuration(activeSeconds)} testId="all-time" />
          <Figure label="Words saved" value={stats.totalWordsAdded.toLocaleString()} testId="all-saved" note="Counts each time a word was saved. Removing a word does not lower it." />
        </dl>
      </section>

      {hasEarlier && (
        <section aria-labelledby="stats-earlier" data-testid="earlier">
          <h4 id="stats-earlier" className="text-sm font-semibold border-b border-border pb-1">Earlier records · all time, older method</h4>
          <p className="text-sm text-muted-foreground pt-2">
            Kept exactly as stored and no longer added to. They used to appear as “Words Read” and time.
          </p>
          <dl className="divide-y divide-border">
            <Figure label="Words loaded" value={stats.totalWordsRead.toLocaleString()} testId="earlier-loaded"
              note="The full length of every text opened, counted the moment it was opened. Not a measure of reading." />
            <Figure label="Time logged" value={stats.totalTimeMinutes > 0 ? formatDuration(stats.totalTimeMinutes * 60) : 'None stored'} testId="earlier-time"
              note="Rounded to whole minutes when a text was closed. A reading under 30 seconds, or one still open when the page closed, was stored as nothing, so this cannot tell a short reading from none." />
          </dl>
          {earlierDays.length > 0 && (
            <details className="pt-1">
              <summary className="text-sm cursor-pointer py-2">Earlier records by day ({earlierDays.length})</summary>
              <ul className="space-y-1 text-sm">
                {earlierDays.map(d => (
                  <li key={d.date} className="flex justify-between gap-2">
                    <span>{readableDay(d.date)}, {d.date.slice(0, 4)}</span>
                    <span className="tabular-nums text-right">{d.wordsRead.toLocaleString()} loaded · {d.timeSpentMinutes > 0 ? `${d.timeSpentMinutes} min` : 'no time stored'}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted-foreground pt-1">These older dates follow the UTC calendar, which can differ from your local date by a day. Only the latest 30 days were kept.</p>
            </details>
          )}
        </section>
      )}

      <details>
        <summary className="text-sm font-semibold cursor-pointer py-2">How these are counted</summary>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p><strong className="text-foreground">Estimated words read</strong> is an estimate, not proof of reading. A paragraph counts once it has stayed on screen for at least the time a fast reader would need ({MAX_WORDS_PER_MINUTE} words a minute), one paragraph at a time, while this tab is in front and you have scrolled, tapped, clicked or pressed a key in the last minute, or narration is speaking. Opening or pasting a text, resizing, translating or jumping to the end counts nothing by itself.</p>
          <p><strong className="text-foreground">Re-reading</strong> a paragraph on the same day is not counted again. Reading the same text on a later day is counted again, so the all-time figure is not a count of unique words. After the page is reloaded only the day’s total for a text is known, so the paragraphs it covers are taken from the start of the text.</p>
          <p><strong className="text-foreground">Active reading time</strong> runs under the same conditions. While narration is paused, neither time nor words are counted until you resume or stop it. Days are your local calendar days.</p>
          <p>Figures recorded before this method were looser: a paragraph counted as soon as it scrolled into view. They are still inside the totals.</p>
        </div>
      </details>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" size="sm">Reset statistics…</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset reading statistics?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>This erases, in this browser, and cannot be undone:</p>
                <ul className="list-disc pl-5 space-y-0.5" data-testid="reset-scope">
                  <li>Estimated words read: {(stats.encounteredWords || 0).toLocaleString()} all time, with every daily figure</li>
                  <li>Active reading time: {formatDuration(activeSeconds).toLowerCase()}</li>
                  <li>Words saved count: {stats.totalWordsAdded.toLocaleString()}</li>
                  {hasEarlier && <li>Earlier records: {stats.totalWordsRead.toLocaleString()} words loaded, with {earlierDays.length} daily {earlierDays.length === 1 ? 'entry' : 'entries'}</li>}
                </ul>
                <p>It keeps your saved words and flashcards, saved readings, notes, settings{dailyGoal ? ` and your daily goal of ${dailyGoal.toLocaleString()}` : ''}.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep statistics</AlertDialogCancel>
            <AlertDialogAction onClick={onReset}>Reset statistics</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});
