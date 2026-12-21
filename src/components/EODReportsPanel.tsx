import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Check, ChevronDown, ChevronRight, ClipboardList, Lightbulb, Loader2, PenLine, RefreshCw, Search, Sparkles, StickyNote, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { setEodRead, useEodReports, useEodTeams } from '@/hooks/useEodReports';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { EodAnalyseDialog } from '@/components/eod/EodAnalyseDialog';
import { EodAnalysesList } from '@/components/eod/EodAnalysesList';
import { catalogueEod, eodCounts, eodDate, eodDayLabel, eodJobTitle, eodMatches, type EodReport } from '@/lib/eodReport';

const todayStrGMT = () => new Date().toISOString().slice(0, 10);

const relativeDay = (day: string, today: string) => {
  const diff = Math.round((eodDate(today).getTime() - eodDate(day).getTime()) / 86_400_000);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : null;
};

/** One clearly bounded part of a report: a titled band, then its content. */
const Section = ({ icon: Icon, title, children }: { icon: typeof StickyNote; title: string; children: React.ReactNode }) => (
  <section className="overflow-hidden rounded-lg border border-border bg-background">
    <h4 className="flex items-center gap-2 border-b border-border bg-muted px-3 py-2 text-xs font-bold uppercase tracking-wider text-foreground">
      <Icon className="h-4 w-4 text-primary" />
      {title}
    </h4>
    <div className="p-3">{children}</div>
  </section>
);

const ReportRow = ({ report, open, onToggle, onRead }: {
  report: EodReport;
  open: boolean;
  onToggle: () => void;
  onRead: (read: boolean) => void;
}) => {
  const counts = eodCounts(report);
  const unread = !report.read_at;
  const operative = report.operative_name || report.team_name;
  const jobs = report.job_notes || [];
  const preview = report.general_notes || jobs.find((j) => j.note)?.note || '';

  return (
    <li className={cn('border-b border-border last:border-b-0', open && 'bg-muted/30')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 sm:px-4"
      >
        <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
        <span
          className={cn('h-2 w-2 shrink-0 rounded-full', unread ? 'bg-primary' : 'bg-transparent')}
          aria-label={unread ? 'Not read yet' : undefined}
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className={cn('text-sm text-foreground', unread ? 'font-bold' : 'font-medium')}>{operative}</span>
            {operative !== report.team_name && <span className="text-xs text-muted-foreground">{report.team_name}</span>}
          </span>
          {!open && preview && <span className="block truncate text-xs text-muted-foreground">{preview}</span>}
        </span>
        <span className="hidden shrink-0 items-center gap-1.5 text-[11px] font-medium sm:flex">
          {counts.jobs > 0 && <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{counts.jobs} job{counts.jobs === 1 ? '' : 's'}</span>}
          {counts.finished > 0 && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">{counts.finished} finished</span>}
          {counts.notFinished > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">{counts.notFinished} not finished</span>}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{format(new Date(report.submitted_at), 'HH:mm')}</span>
      </button>

      {open && (
        <div className="space-y-4 px-4 pb-4 pt-1 pl-[3.25rem] sm:pl-[4.25rem]">
          {jobs.length > 0 && (
            <Section icon={ClipboardList} title={`Jobs (${jobs.length})`}>
              <ol className="space-y-3">
                {jobs.map((j, i) => (
                  <li
                    key={i}
                    className={cn(
                      'overflow-hidden rounded-md border border-border border-l-4',
                      j.status === 'finished' ? 'border-l-emerald-500' : j.status === 'not_finished' ? 'border-l-amber-500' : 'border-l-slate-400',
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-muted/50 px-3 py-2">
                      <span className="rounded bg-foreground px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-background">Job {i + 1}</span>
                      <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                        {eodJobTitle(j)}
                        {j.address && <span className="block text-xs font-normal text-muted-foreground">{j.address}</span>}
                      </span>
                      {j.status === 'finished' && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Finished</span>}
                      {j.status === 'not_finished' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Not finished</span>}
                    </div>
                    <dl className="divide-y divide-border/60 px-3 text-sm">
                      {[
                        ['Description', j.description],
                        ['Status', j.status === 'finished' ? 'Finished' : j.status === 'not_finished' ? 'Not finished' : 'Not specified'],
                        ['Work carried out', j.note],
                        ['Next step', j.nextStep],
                        ['Outstanding works', j.outstandingWorks],
                      ].map(([title, text]) => text ? (
                        <div key={title} className="grid gap-0.5 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
                          <dt className="text-xs font-semibold text-muted-foreground">{title}</dt>
                          <dd className="whitespace-pre-wrap leading-relaxed text-foreground/90">{text}</dd>
                        </div>
                      ) : null)}
                    </dl>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {report.general_notes && (
            <Section icon={StickyNote} title="General notes about the day">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{report.general_notes}</p>
            </Section>
          )}

          {report.productivity_ideas && (
            <Section icon={Lightbulb} title="Ideas on increasing productivity">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                {report.productivity_ideas}
              </p>
            </Section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <PenLine className="h-4 w-4 text-primary" />
              Signed off by <span className="font-semibold text-foreground">{report.signed_off_by || operative}</span>
              · sent {format(new Date(report.submitted_at), 'HH:mm')}
              {report.read_at && <> · read {format(new Date(report.read_at), 'd MMM HH:mm')}</>}
            </p>
            <div className="flex items-center gap-2">
              {unread ? (
                <Button size="sm" onClick={() => onRead(true)} className="gap-1.5">
                  <Check className="h-4 w-4" />
                  Mark as read and close
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="ghost" onClick={() => onRead(false)}>Mark as unread</Button>
                  <Button size="sm" variant="outline" onClick={onToggle}>Close</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
};

export const EODReportsPanel = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('eodSearch') || '';
  const unreadOnly = searchParams.get('eodUnread') === '1';
  const view = searchParams.get('eodView') === 'analysis' ? 'analysis' : 'reports';
  const openAnalysis = searchParams.get('eodAnalysis');
  const { canEdit } = useAdminAuth();
  const [analysing, setAnalysing] = useState(false);
  const setParams = (changes: Record<string, string | null>) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  const setParam = (key: string, value: string | null) => setParams({ [key]: value });

  const { reports, isLoading, error, hasOlder, loadOlder, isLoadingOlder, refresh, isRefreshing, loadedFrom } = useEodReports();
  const { data: teams = [] } = useEodTeams();
  const today = todayStrGMT();

  const [openReports, setOpenReports] = useState<Set<string>>(new Set());
  // Days are open or closed by hand; until touched, only the newest day is open.
  const [dayOpen, setDayOpen] = useState<Record<string, boolean>>({});
  const [showWaiting, setShowWaiting] = useState(false);

  const shown = useMemo(
    () => reports.filter((r) => (!unreadOnly || !r.read_at || openReports.has(r.id)) && eodMatches(r, search)),
    [reports, unreadOnly, search, openReports],
  );
  const months = useMemo(() => catalogueEod(shown), [shown]);
  const newestDay = months[0]?.days[0]?.date;
  const filtering = search.trim() !== '' || unreadOnly;
  const isDayOpen = (date: string) => dayOpen[date] ?? (filtering || date === newestDay);

  const unreadTotal = reports.filter((r) => !r.read_at).length;
  const todayReports = reports.filter((r) => r.report_date === today);
  const waiting = teams.filter((t) => !todayReports.some((r) => t.ids.includes(r.team_id) || r.team_name === t.name));

  const toggleReport = (id: string) =>
    setOpenReports((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const markRead = async (report: EodReport, read: boolean) => {
    if (read) setOpenReports((prev) => { const next = new Set(prev); next.delete(report.id); return next; });
    try {
      await setEodRead(report.id, read);
      await queryClient.invalidateQueries({ queryKey: ['eod'] });
    } catch {
      toast({ title: 'Could not save', description: 'The report was not marked. Please try again.', variant: 'destructive' });
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card">
      {/* Heading and tools */}
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-foreground">End of Day reports</h2>
          <p className="text-xs text-muted-foreground">
            {unreadTotal > 0 ? `${unreadTotal} not read yet` : 'All read'} · sent by the teams from their phones
          </p>
        </div>
        <div className="flex rounded-md border border-border p-0.5" role="group" aria-label="What to show">
          {(['reports', 'analysis'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setParams({ eodView: v === 'analysis' ? 'analysis' : null })}
              className={cn('rounded px-3 py-1 text-sm font-medium transition-colors', view === v ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}
            >
              {v === 'reports' ? 'Reports' : 'Analysis'}
            </button>
          ))}
        </div>
        {canEdit && (
          <Button size="sm" className="gap-1.5" onClick={() => setAnalysing(true)}>
            <Sparkles className="h-4 w-4" />
            Analyse
          </Button>
        )}
        {view === 'reports' && (
        <>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setParam('eodSearch', e.target.value || null)}
            placeholder="Search name, job or words"
            aria-label="Search End of Day reports"
            className="h-9 pl-8 pr-8 text-sm"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setParam('eodSearch', null)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button
          size="sm"
          variant={unreadOnly ? 'default' : 'outline'}
          aria-pressed={unreadOnly}
          onClick={() => setParam('eodUnread', unreadOnly ? null : '1')}
        >
          Unread only
        </Button>
        <Button size="sm" variant="outline" onClick={() => refresh()} disabled={isRefreshing} aria-label="Refresh reports">
          {isRefreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
        </>
        )}
      </div>

      {view === 'analysis' ? (
        <div className="p-4">
          <EodAnalysesList
            openId={openAnalysis}
            onOpenChange={(id) => setParams({ eodAnalysis: id })}
            canRun={canEdit}
            onAnalyse={() => setAnalysing(true)}
          />
        </div>
      ) : (
      <>
      {/* Today at a glance */}
      {teams.length > 0 && (
        <div className="border-b border-border bg-muted/30 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold text-foreground">Today</span>
            <span className="text-emerald-700 dark:text-emerald-400"><span className="font-bold tabular-nums">{todayReports.length}</span> received</span>
            {waiting.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowWaiting((v) => !v)}
                aria-expanded={showWaiting}
                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <span className="font-bold tabular-nums">{waiting.length}</span> not sent yet
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showWaiting && 'rotate-180')} />
              </button>
            ) : (
              <span className="text-muted-foreground">Every team has sent theirs</span>
            )}
          </div>
          {showWaiting && waiting.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {waiting.map((t) => (
                <span key={t.name} className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-muted-foreground">{t.name}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* The catalogue */}
      <div className="p-4">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading reports…
          </div>
        ) : error ? (
          <div className="py-12 text-center">
            <p className="text-sm text-destructive">The reports could not be loaded.</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => refresh()}>Try again</Button>
          </div>
        ) : months.length === 0 ? (
          <div className="py-12 text-center">
            <ClipboardList className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium text-foreground">
              {filtering ? 'No report matches.' : 'No End of Day reports yet.'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {filtering ? 'Try other words, or turn off Unread only.' : 'Reports appear here as soon as a team presses EOD on their phone and sends one.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {months.map((month) => (
              <section key={month.month}>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{month.month}</h3>
                <div className="space-y-2">
                  {month.days.map((day) => {
                    const open = isDayOpen(day.date);
                    const tag = relativeDay(day.date, today);
                    return (
                      <div key={day.date} className="overflow-hidden rounded-lg border border-border bg-background">
                        <button
                          type="button"
                          onClick={() => setDayOpen((prev) => ({ ...prev, [day.date]: !open }))}
                          aria-expanded={open}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50 sm:px-4"
                        >
                          <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
                          <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                            {eodDayLabel(day.date)}
                            {tag && <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">{tag}</span>}
                          </span>
                          {day.unread > 0 && (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">{day.unread} unread</span>
                          )}
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {day.reports.length} report{day.reports.length === 1 ? '' : 's'}
                          </span>
                        </button>
                        {open && (
                          <ul className="border-t border-border">
                            {day.reports.map((r) => (
                              <ReportRow
                                key={r.id}
                                report={r}
                                open={openReports.has(r.id)}
                                onToggle={() => toggleReport(r.id)}
                                onRead={(read) => markRead(r, read)}
                              />
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {!isLoading && !error && (hasOlder || loadedFrom) && (
          <div className="mt-6 flex flex-col items-center gap-2 text-xs text-muted-foreground">
            {hasOlder ? (
              <Button size="sm" variant="outline" onClick={() => loadOlder()} disabled={isLoadingOlder}>
                {isLoadingOlder && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Show older reports
              </Button>
            ) : reports.length > 0 ? (
              <span>That is every report.</span>
            ) : null}
          </div>
        )}
      </div>
      </>
      )}

      {analysing && (
        <EodAnalyseDialog
          open
          onOpenChange={setAnalysing}
          onStarted={(id) => setParams({ eodView: 'analysis', eodAnalysis: id })}
        />
      )}
    </div>
  );
};
