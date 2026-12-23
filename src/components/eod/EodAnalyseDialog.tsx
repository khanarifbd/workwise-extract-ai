import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useEodReportsBetween, startEodAnalysis } from '@/hooks/useEodAnalyses';
import { MAX_ANALYSIS_REPORTS, periodStart, reportsToAnalyse, teamsInReports } from '@/lib/eodAnalysis';
import { catalogueEod, eodCounts, eodDayLabel } from '@/lib/eodReport';

const todayStrGMT = () => new Date().toISOString().slice(0, 10);
const PERIODS = [7, 14, 30, 90];

const Step = ({ n, title, aside, children }: { n: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) => (
  <section className="overflow-hidden rounded-lg border border-border">
    <div className="flex items-center gap-2 border-b border-border bg-muted px-3 py-2">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{n}</span>
      <h3 className="flex-1 text-sm font-bold text-foreground">{title}</h3>
      {aside}
    </div>
    <div className="p-3">{children}</div>
  </section>
);

export const EodAnalyseDialog = ({ open, onOpenChange, onStarted }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted: (id: string) => void;
}) => {
  const today = todayStrGMT();
  const [from, setFrom] = useState(() => periodStart(today, 30));
  const [to, setTo] = useState(today);
  const [teams, setTeams] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const { data: reports = [], isLoading, error } = useEodReportsBetween(from, to, open);
  const teamList = useMemo(() => teamsInReports(reports), [reports]);
  const inTeams = useMemo(() => reportsToAnalyse(reports, { teams, excluded: [] }), [reports, teams]);
  const chosen = useMemo(() => reportsToAnalyse(reports, { teams, excluded }), [reports, teams, excluded]);
  const chosenIds = useMemo(() => new Set(chosen.map((r) => r.id)), [chosen]);
  const days = useMemo(() => catalogueEod(inTeams).flatMap((m) => m.days), [inTeams]);
  const matching = reports.filter((r) => teams.length === 0 || teams.includes(r.team_name)).length;
  const activePeriod = to === today ? PERIODS.find((d) => periodStart(today, d) === from) : undefined;

  const toggleTeam = (name: string) =>
    setTeams((prev) => (prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]));
  const toggleReport = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = async () => {
    setStarting(true);
    setProblem(null);
    try {
      const id = await startEodAnalysis(chosen.map((r) => r.id));
      onStarted(id);
      onOpenChange(false);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The analysis could not be started.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-5 py-4 text-left">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base">Analyse End of Day reports</DialogTitle>
              <DialogDescription className="mt-1 text-xs leading-relaxed">
                <span className="font-semibold text-foreground">EOD Analyst</span> — operations manager, site manager and productivity
                analyst with 25 years' experience. Reads the reports you choose and writes up how to raise productivity and
                efficiency, and the behaviours, habits and trends worth knowing.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <Step n={1} title="Period">
            <div className="flex flex-wrap items-center gap-2">
              {PERIODS.map((d) => (
                <Button
                  key={d}
                  type="button"
                  size="sm"
                  variant={activePeriod === d ? 'default' : 'outline'}
                  aria-pressed={activePeriod === d}
                  onClick={() => { setFrom(periodStart(today, d)); setTo(today); }}
                >
                  Last {d} days
                </Button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <label htmlFor="eod-analyse-from" className="text-muted-foreground">From</label>
              <Input id="eod-analyse-from" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="h-9 w-40" />
              <label htmlFor="eod-analyse-to" className="text-muted-foreground">to</label>
              <Input id="eod-analyse-to" type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} className="h-9 w-40" />
            </div>
          </Step>

          <Step n={2} title="Teams" aside={<span className="text-xs text-muted-foreground">{teams.length === 0 ? 'All teams' : `${teams.length} chosen`}</span>}>
            {teamList.length === 0 ? (
              <p className="text-sm text-muted-foreground">{isLoading ? 'Loading…' : 'No team sent a report in this period.'}</p>
            ) : (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Teams to analyse">
                <button
                  type="button"
                  aria-pressed={teams.length === 0}
                  onClick={() => setTeams([])}
                  className={cn('rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                    teams.length === 0 ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted')}
                >
                  All teams
                </button>
                {teamList.map((t) => {
                  const on = teams.includes(t.name);
                  return (
                    <button
                      key={t.name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleTeam(t.name)}
                      className={cn('rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted')}
                    >
                      {t.name} <span className={cn('tabular-nums', on ? 'opacity-80' : 'text-muted-foreground')}>{t.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Step>

          <Step
            n={3}
            title="Reports"
            aside={inTeams.length > 0 && (
              <span className="flex items-center gap-3 text-xs">
                <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setExcluded(new Set())}>Tick all</button>
                <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setExcluded(new Set(inTeams.map((r) => r.id)))}>Untick all</button>
              </span>
            )}
          >
            {isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading reports…</p>
            ) : error ? (
              <p className="text-sm text-destructive">The reports could not be loaded.</p>
            ) : days.length === 0 ? (
              <p className="text-sm text-muted-foreground">No End of Day reports in this period. Choose a longer period.</p>
            ) : (
              <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
                {days.map((day) => (
                  <div key={day.date}>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{eodDayLabel(day.date)}</p>
                    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
                      {day.reports.map((r) => {
                        const counts = eodCounts(r);
                        const id = `eod-analyse-${r.id}`;
                        return (
                          <li key={r.id}>
                            <label htmlFor={id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50">
                              <Checkbox id={id} checked={chosenIds.has(r.id)} onCheckedChange={() => toggleReport(r.id)} />
                              <span className="min-w-0 flex-1 truncate text-sm">
                                <span className="font-semibold text-foreground">{r.operative_name || r.team_name}</span>
                                {r.operative_name && r.operative_name !== r.team_name && <span className="ml-2 text-xs text-muted-foreground">{r.team_name}</span>}
                              </span>
                              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                                {counts.jobs > 0 && `${counts.jobs} job${counts.jobs === 1 ? '' : 's'} · `}{format(new Date(r.submitted_at), 'HH:mm')}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            {matching > MAX_ANALYSIS_REPORTS && (
              <p className="mt-2 text-xs text-muted-foreground">
                One analysis reads up to {MAX_ANALYSIS_REPORTS} reports, so only the newest {MAX_ANALYSIS_REPORTS} are listed. Shorten the period to analyse older ones.
              </p>
            )}
          </Step>

          {problem && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{problem}</p>}
        </div>

        <DialogFooter className="flex-row items-center gap-3 border-t border-border px-5 py-3 sm:justify-between">
          <p className="min-w-0 flex-1 text-left text-xs text-muted-foreground">
            {chosen.length === 0 ? 'Tick at least one report.' : 'The report is ready in a minute or two and is kept under Analysis.'}
          </p>
          <Button type="button" onClick={run} disabled={starting || chosen.length === 0} className="shrink-0 gap-2">
            {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Analyse {chosen.length} report{chosen.length === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
