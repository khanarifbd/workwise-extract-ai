import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  AlertTriangle, BarChart3, ChevronRight, ClipboardCheck, Construction, Lightbulb, ListChecks, Loader2, Sparkles, Target,
  Trash2, TrendingUp, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { deleteEodAnalysis, useEodAnalyses } from '@/hooks/useEodAnalyses';
import { analysisState, type EodAnalysis, type EodAnalysisContent, type Level } from '@/lib/eodAnalysis';
import { eodDate } from '@/lib/eodReport';

const shortDay = (day: string) => format(eodDate(day), 'd MMM yyyy');
const period = (a: EodAnalysis) =>
  !a.date_from || !a.date_to ? '' : a.date_from === a.date_to ? shortDay(a.date_from) : `${shortDay(a.date_from)} – ${shortDay(a.date_to)}`;

const LEVEL: Record<Level, string> = {
  high: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  low: 'bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
};
const Pill = ({ className, children }: { className: string; children: React.ReactNode }) => (
  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', className)}>{children}</span>
);

const Part = ({ icon: Icon, title, count, children }: { icon: typeof Users; title: string; count?: number; children: React.ReactNode }) => (
  <section className="overflow-hidden rounded-lg border border-border bg-background">
    <h4 className="flex items-center gap-2 border-b border-border bg-muted px-3 py-2 text-xs font-bold uppercase tracking-wider text-foreground">
      <Icon className="h-4 w-4 text-primary" />
      <span className="flex-1">{title}</span>
      {count !== undefined && <span className="font-semibold tabular-nums text-muted-foreground">{count}</span>}
    </h4>
    <div className="p-3">{children}</div>
  </section>
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-0.5 py-1.5 sm:grid-cols-[9rem_1fr] sm:gap-3">
    <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
    <dd className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{children}</dd>
  </div>
);

const Card = ({ title, badge, accent, children }: { title: string; badge?: React.ReactNode; accent?: string; children: React.ReactNode }) => (
  <li className={cn('rounded-md border border-border border-l-4 bg-background', accent || 'border-l-primary/60')}>
    <div className="flex items-start gap-2 border-b border-border bg-muted/40 px-3 py-2">
      <p className="min-w-0 flex-1 text-sm font-semibold text-foreground">{title}</p>
      {badge}
    </div>
    <dl className="divide-y divide-border/60 px-3 py-1">{children}</dl>
  </li>
);

const Figure = ({ value, label }: { value: number; label: string }) => (
  <div className="rounded-md border border-border bg-background px-3 py-2">
    <p className="text-xl font-bold tabular-nums text-foreground">{value}</p>
    <p className="text-xs text-muted-foreground">{label}</p>
  </div>
);

const Report = ({ content }: { content: EodAnalysisContent }) => {
  const stats = content.stats;
  return (
    <div className="space-y-4">
      <Part icon={ClipboardCheck} title="Summary">
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{content.summary}</p>
        {content.keyFindings?.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
            {content.keyFindings.map((f, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                {f}
              </li>
            ))}
          </ul>
        )}
      </Part>

      {stats && (
        <Part icon={BarChart3} title="The figures">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Figure value={stats.reports} label="reports read" />
            <Figure value={stats.days} label="days covered" />
            <Figure value={stats.jobs} label="jobs detailed" />
            <Figure value={stats.finished} label="finished" />
            <Figure value={stats.notFinished} label="not finished" />
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-1.5 pr-3 font-semibold">Team</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Reports</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Jobs</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Finished</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Not finished</th>
                  <th className="px-2 py-1.5 text-right font-semibold">With outstanding works</th>
                  <th className="py-1.5 pl-2 text-right font-semibold">Usually sent</th>
                </tr>
              </thead>
              <tbody>
                {stats.teams.map((t) => (
                  <tr key={t.team} className="border-b border-border/60 last:border-b-0">
                    <td className="py-1.5 pr-3 font-medium text-foreground">{t.team}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{t.reports}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{t.jobs}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{t.finished}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{t.notFinished}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{t.withOutstanding}</td>
                    <td className="py-1.5 pl-2 text-right tabular-nums">{t.averageSent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Part>
      )}

      {content.productivity?.length > 0 && (
        <Part icon={TrendingUp} title="Ways to increase productivity and efficiency" count={content.productivity.length}>
          <ul className="space-y-3">
            {content.productivity.map((p, i) => (
              <Card key={i} title={p.title} badge={<Pill className={LEVEL[p.impact]}>{p.impact} impact</Pill>}>
                <Field label="What the reports show">{p.evidence}</Field>
                <Field label="Recommendation">{p.recommendation}</Field>
              </Card>
            ))}
          </ul>
        </Part>
      )}

      {content.behaviours?.length > 0 && (
        <Part icon={Users} title="Behaviours, habits and trends" count={content.behaviours.length}>
          <ul className="space-y-3">
            {content.behaviours.map((b, i) => (
              <Card
                key={i}
                title={b.title}
                accent={b.kind === 'positive' ? 'border-l-emerald-500' : b.kind === 'concern' ? 'border-l-amber-500' : 'border-l-slate-400'}
                badge={
                  <Pill className={b.kind === 'positive' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : b.kind === 'concern' ? LEVEL.medium : LEVEL.low}>
                    {b.kind === 'positive' ? 'Good practice' : b.kind === 'concern' ? 'Concern' : 'Trend'}
                  </Pill>
                }
              >
                <Field label="What is happening">{b.observation}</Field>
                <Field label="Who">{b.teams}</Field>
                <Field label="Why it matters">{b.meaning}</Field>
              </Card>
            ))}
          </ul>
        </Part>
      )}

      {content.teams?.length > 0 && (
        <Part icon={Target} title="Team by team" count={content.teams.length}>
          <ul className="space-y-3">
            {content.teams.map((t, i) => (
              <Card key={i} title={t.team}>
                <Field label="Strengths">{t.strengths}</Field>
                <Field label="Concerns">{t.concerns}</Field>
                <Field label="Recommendation">{t.recommendation}</Field>
              </Card>
            ))}
          </ul>
        </Part>
      )}

      {content.blockers?.length > 0 && (
        <Part icon={Construction} title="What keeps slowing work down" count={content.blockers.length}>
          <ul className="space-y-3">
            {content.blockers.map((b, i) => (
              <Card key={i} title={b.issue} accent="border-l-red-500">
                <Field label="What the reports show">{b.evidence}</Field>
                <Field label="Fix">{b.fix}</Field>
              </Card>
            ))}
          </ul>
        </Part>
      )}

      {content.teamIdeas?.length > 0 && (
        <Part icon={Lightbulb} title="Ideas from the teams" count={content.teamIdeas.length}>
          <ul className="space-y-3">
            {content.teamIdeas.map((t, i) => (
              <Card key={i} title={t.idea} accent="border-l-amber-400">
                <Field label="Raised by">{t.raisedBy}</Field>
                <Field label="Assessment">{t.assessment}</Field>
              </Card>
            ))}
          </ul>
        </Part>
      )}

      {content.actions?.length > 0 && (
        <Part icon={ListChecks} title="Recommended actions for management" count={content.actions.length}>
          <ol className="divide-y divide-border">
            {content.actions.map((a, i) => (
              <li key={i} className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-relaxed text-foreground">{a.action}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{a.owner} · {a.timeframe}</p>
                </div>
                <Pill className={LEVEL[a.priority]}>{a.priority} priority</Pill>
              </li>
            ))}
          </ol>
        </Part>
      )}

      {content.confidence && (
        <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">How far to rely on this: </span>{content.confidence}
        </p>
      )}
    </div>
  );
};

export const EodAnalysesList = ({ openId, onOpenChange, canRun, onAnalyse }: {
  openId: string | null;
  onOpenChange: (id: string | null) => void;
  canRun: boolean;
  onAnalyse: () => void;
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: analyses = [], isLoading, error, refetch } = useEodAnalyses();
  const [deleting, setDeleting] = useState<EodAnalysis | null>(null);

  const remove = async () => {
    if (!deleting) return;
    try {
      await deleteEodAnalysis(deleting.id);
      if (openId === deleting.id) onOpenChange(null);
      await queryClient.invalidateQueries({ queryKey: ['eod-analyses'] });
    } catch {
      toast({ title: 'Could not delete', description: 'The analysis is still there. Please try again.', variant: 'destructive' });
    } finally {
      setDeleting(null);
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading analyses…</div>;
  }
  if (error) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-destructive">The analyses could not be loaded.</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => refetch()}>Try again</Button>
      </div>
    );
  }
  if (analyses.length === 0) {
    return (
      <div className="py-12 text-center">
        <Sparkles className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
        <p className="text-sm font-medium text-foreground">No analysis yet.</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
          The EOD Analyst reads the reports you choose and writes up how to raise productivity and efficiency, and the behaviours, habits and trends worth knowing.
        </p>
        {canRun && <Button size="sm" className="mt-4 gap-2" onClick={onAnalyse}><Sparkles className="h-4 w-4" /> Analyse reports</Button>}
      </div>
    );
  }

  return (
    <>
      <ul className="space-y-2">
        {analyses.map((a) => {
          const state = analysisState(a);
          const open = openId === a.id && state === 'ready';
          const scope = `${a.report_count} report${a.report_count === 1 ? '' : 's'} · ${a.team_names.join(', ')}`;
          return (
            <li key={a.id} className="overflow-hidden rounded-lg border border-border bg-background">
              <div className="flex items-center gap-2 pr-2">
                <button
                  type="button"
                  disabled={state !== 'ready'}
                  aria-expanded={open}
                  onClick={() => onOpenChange(open ? null : a.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left enabled:hover:bg-muted/50 sm:px-4"
                >
                  {state === 'running' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    : state === 'failed' ? <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
                    : <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {state === 'running' ? `The analyst is reading ${a.report_count} report${a.report_count === 1 ? '' : 's'}…`
                        : state === 'failed' ? 'Analysis not finished'
                        : a.title || 'EOD analysis'}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {state === 'running' ? 'Usually ready in a minute or two. You can carry on working.'
                        : state === 'failed' ? (a.error || 'It stopped before the report was written. Run it again.')
                        : `${period(a)} · ${scope}`}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block">{format(new Date(a.created_at), 'd MMM yyyy HH:mm')}</span>
                </button>
                {canRun && state !== 'running' && (
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive" aria-label="Delete this analysis" onClick={() => setDeleting(a)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {open && a.content && (
                <div className="border-t border-border bg-muted/30 p-3 sm:p-4">
                  <p className="mb-3 text-xs text-muted-foreground">
                    Written by the EOD Analyst from {scope}, {period(a)}{a.requested_by ? ` · asked for by ${a.requested_by}` : ''}.
                  </p>
                  <Report content={a.content} />
                  <div className="mt-4 flex justify-end">
                    <Button size="sm" variant="outline" onClick={() => onOpenChange(null)}>Close</Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this analysis?</AlertDialogTitle>
            <AlertDialogDescription>The analysis is removed for everyone. The End of Day reports it was written from are not touched.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
