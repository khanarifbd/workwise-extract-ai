import { CommandTabs } from "@/components/command/CommandTabs";
import { getContractInfo } from '@/lib/contract';
import { ContractSwitch } from '@/components/ContractSwitch';
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, AlertTriangle, Clock, CheckCircle2, Flag,
  StickyNote, Eye, ShieldCheck, Package, Camera, FileText,
  PenSquare, Plus, Filter, Download, Wrench, CalendarClock, UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useSectionTone } from "@/lib/sectionTheme";
import { PipelineActions } from "@/components/command/PipelineActions";
import { useCommandMetrics } from "@/hooks/useCommandMetrics";
import { useTrackerJobs, type TrackerRow } from "@/hooks/useTrackerJobs";
import { MetricsDriftBanner } from "@/components/command/MetricsIntegrityPanel";
import { JobDetailsDialog } from "@/components/command/JobDetailsDialog";
import { useAdminAuth } from "@/hooks/useAdminAuth";

// Rows are derived from canonical job data via `useTrackerJobs('aa')`.


const Tick = ({ ok }: { ok: boolean }) => ok ? (
  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
) : (
  <AlertTriangle className="h-4 w-4 text-amber-500" />
);

const toneMap = {
  blue:    "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  amber:   "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
  red:     "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30",
} as const;

const SummaryPill = ({ label, value, tone }: { label: string; value: string; tone: keyof typeof toneMap }) => (
  <div className={cn("rounded-xl border px-3 py-2 text-center", toneMap[tone])}>
    <div className="text-[10px] uppercase tracking-wide font-medium opacity-80">{label}</div>
    <div className="text-xl font-bold tabular-nums leading-tight">{value}</div>
  </div>
);

const SectionHeader = ({
  title, count, icon: Icon, accent,
}: { title: string; count: number; icon: typeof Flag; accent: string }) => (
  <header className="flex items-center justify-between px-5 py-3 border-b">
    <div className="flex items-center gap-2.5">
      <span className={cn("rounded-lg p-1.5", accent)}>
        <Icon className="h-4 w-4 text-white" />
      </span>
      <h2 className="text-base sm:text-lg font-semibold">{title}</h2>
    </div>
    <Badge variant="outline" className="tabular-nums">{count}</Badge>
  </header>
);

const Stat = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-md border bg-muted/30 px-2 py-1.5 text-center">
    <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
    <div className="font-semibold flex items-center justify-center mt-0.5">{value}</div>
  </div>
);

const AAJobTracker = () => {
  const navigate = useNavigate();
  const { canEdit } = useAdminAuth();
  const [log, setLog] = useState<string | null>(null);
  const [detailsRow, setDetailsRow] = useState<TrackerRow | null>(null);
  const fire = (msg: string) => { setLog(msg); console.log(`[AA-Tracker] ${msg}`); setTimeout(() => setLog(null), 1500); };

  const cm = useCommandMetrics();
  const tracker = useTrackerJobs('aa');
  const IN_PROGRESS = tracker.inProgress;
  const COMPLETED = tracker.completed;
  const PIPELINE = tracker.pipeline;

  // Pills mirror the on-screen section lists 1:1 so Command always matches
  // what Nav can see (and the canonical Genie figures for the same scope).
  const stats = useMemo(() => ({
    target: 6,
    completed: COMPLETED.length,        // = completed today (canonical)
    inProgress: IN_PROGRESS.length,     // = active & booked today
    flagged: tracker.urgent.length,     // = open flags
    activeTotal: cm.aa.active,          // canonical A&A active backlog
  }), [COMPLETED.length, IN_PROGRESS.length, tracker.urgent.length, cm.aa.active]);

  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const aaInProgressTone = useSectionTone("aa.in_progress", "In Progress",     "A&A Tracker", "powder");
  const aaCompletedTone  = useSectionTone("aa.completed",   "Completed Today", "A&A Tracker", "glacial");
  const aaPipelineTone   = useSectionTone("aa.pipeline",    "Tomorrow Pipeline", "A&A Tracker", "arctic");


  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100 via-sky-200 to-sky-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 pb-24">
      <div className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8 space-y-5">
        <CommandTabs />
        <MetricsDriftBanner />


        {/* Header */}
        <div className="rounded-2xl border bg-card p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="Back">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Genie · Adaption &amp; Assistance</p>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight">A&amp;A Job Tracker <span className="font-semibold opacity-70">· {getContractInfo().title}</span></h1>
                <ContractSwitch className="mt-1.5" />
                <p className="text-sm text-muted-foreground">{today}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 lg:gap-3">
              <SummaryPill label="Target/day" value={`${stats.target}`} tone="blue" />
              <SummaryPill label="Completed today" value={`${stats.completed}`} tone="emerald" />
              <SummaryPill label="Booked today" value={`${stats.inProgress}`} tone="amber" />
              <SummaryPill label="Active backlog" value={`${stats.activeTotal}`} tone="blue" />
              <SummaryPill label="Flagged" value={`${stats.flagged}`} tone="red" />
            </div>
          </div>
        </div>

        {/* In progress */}
        <div className={cn("rounded-3xl border-2 p-2 sm:p-3 shadow-md", aaInProgressTone)}>
        <section className="rounded-2xl border bg-card shadow-sm overflow-hidden">
          <SectionHeader title="In Progress" count={IN_PROGRESS.length} icon={Wrench} accent="bg-amber-500" />

          {/* Desktop / landscape table */}
          <div className="hidden md:block overflow-x-auto overflow-y-auto overscroll-contain max-h-[60vh]">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="text-left px-5 py-2.5 font-medium">Job</th>
                  <th className="text-left px-5 py-2.5 font-medium">Team / Address</th>
                  <th className="text-left px-5 py-2.5 font-medium">Elapsed</th>
                  <th className="text-left px-5 py-2.5 font-medium">Job Type (A&amp;A)</th>
                  <th className="text-center px-5 py-2.5 font-medium">Materials</th>
                  <th className="text-right px-5 py-2.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {IN_PROGRESS.map((j) => (
                  <tr key={j.id} className="border-t hover:bg-muted/30">
                    <td className="px-5 py-3 font-semibold tabular-nums">{j.jobNumber}</td>
                    <td className="px-5 py-3">
                      <div className="font-medium">{j.team}</div>
                      <div className="text-xs text-muted-foreground">{j.address}</div>
                    </td>
                    <td className="px-5 py-3 tabular-nums">{j.elapsed}</td>
                    <td className="px-5 py-3 text-muted-foreground max-w-[280px]">{(j.job as any).description ?? "—"}</td>
                    <td className="px-5 py-3 text-center"><Tick ok={j.materialsOK} /></td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setDetailsRow(j)}><Eye className="h-3.5 w-3.5 mr-1" />Details</Button>
                        {canEdit && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => fire(`Note ${j.jobNumber}`)}><StickyNote className="h-3.5 w-3.5 mr-1" />Note</Button>
                            <Button size="sm" variant="outline" onClick={() => fire(`Flag ${j.jobNumber}`)}><Flag className="h-3.5 w-3.5 mr-1" />Flag</Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="md:hidden divide-y max-h-[60vh] overflow-y-auto overscroll-contain">
            {IN_PROGRESS.map((j) => (
              <li key={j.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold tabular-nums">{j.jobNumber}</div>
                    <div className="text-xs text-muted-foreground">{j.team} · {j.address}</div>
                  </div>
                  <Badge variant="outline" className="bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300">A&amp;A</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{(j.job as any).description ?? "—"}</p>
                <div className="grid grid-cols-2 gap-1 text-xs">
                  <Stat label="Elapsed" value={j.elapsed} />
                  <Stat label="Materials" value={<Tick ok={j.materialsOK} />} />
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => setDetailsRow(j)}><Eye className="h-3.5 w-3.5 mr-1" />Details</Button>
                  {canEdit && (
                    <>
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => fire(`Note ${j.jobNumber}`)}><StickyNote className="h-3.5 w-3.5 mr-1" />Note</Button>
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => fire(`Flag ${j.jobNumber}`)}><Flag className="h-3.5 w-3.5 mr-1" />Flag</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
        </div>

        {/* Completed today */}
        <div className={cn("rounded-3xl border-2 p-2 sm:p-3 shadow-md", aaCompletedTone)}>
        <section className="rounded-2xl border bg-card shadow-sm overflow-hidden">
          <SectionHeader title="Completed Today" count={COMPLETED.length} icon={CheckCircle2} accent="bg-emerald-500" />
          <ul className="divide-y max-h-[60vh] overflow-y-auto overscroll-contain">
            {COMPLETED.map((c) => (
              <li key={c.id} className="px-5 py-3 flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
                  <span className="font-semibold tabular-nums">{c.jobNumber}</span>
                  <Badge variant="outline">{c.team}</Badge>
                  <span className="text-xs text-muted-foreground">Duration {c.duration}</span>
                  <span className="text-xs text-muted-foreground">· Signed off {c.signOffTime}</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1"><Camera className="h-3.5 w-3.5 text-muted-foreground" /><Tick ok={c.photosOK} /> Photos</span>
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-muted-foreground" /><Tick ok={c.descriptionOK} /> Desc</span>
                  <span className="inline-flex items-center gap-1"><PenSquare className="h-3.5 w-3.5 text-muted-foreground" /><Tick ok={c.signed} /> Signed</span>
                </div>
                <Button size="sm" variant="outline" onClick={() => fire(`Sign-off ${c.jobNumber}`)}>
                  <ShieldCheck className="h-3.5 w-3.5 mr-1" />View Sign-off
                </Button>
              </li>
            ))}
          </ul>
        </section>
        </div>

        {/* Tomorrow's pipeline */}
        <div className={cn("rounded-3xl border-2 p-2 sm:p-3 shadow-md", aaPipelineTone)}>
        <section className="rounded-2xl border bg-card shadow-sm overflow-hidden">
          <SectionHeader title="Tomorrow's Pipeline" count={PIPELINE.length} icon={CalendarClock} accent="bg-blue-500" />
          {PIPELINE.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">No A&amp;A jobs booked for tomorrow.</p>
          ) : (
            <ul className="divide-y max-h-[60vh] overflow-y-auto overscroll-contain">
              {PIPELINE.map((p) => (
                <li key={p.id} className="px-5 py-3 flex flex-col lg:flex-row lg:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold tabular-nums">{p.jobNumber}</span>
                      <Badge variant="outline">{p.team}</Badge>
                      <Badge variant="outline" className="bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300">A&amp;A</Badge>
                      {p.preVisitNeeded && (
                        <Badge className="bg-amber-500 hover:bg-amber-500 text-white">Pre-visit needed</Badge>
                      )}
                      {p.risk && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                          <AlertTriangle className="h-3 w-3" /> {p.risk}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{p.address}</p>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{(p.job as any).description ?? p.description}</p>
                  </div>
                  <PipelineActions row={p} />
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>

        {log && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-full bg-foreground text-background text-xs font-medium px-4 py-2 shadow-lg">
            {log}
          </div>
        )}
      </div>

      {/* Bottom bar */}
      <div className="fixed bottom-0 inset-x-0 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/75 z-40">
        <div className="mx-auto max-w-[1400px] px-4 py-3 flex items-center justify-between gap-2">
          <Link to="/command" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Command
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => fire("Filter")}><Filter className="h-4 w-4 mr-1.5" />Filter</Button>
            {canEdit && (
              <>
                <Button variant="outline" size="sm" onClick={() => fire("Export")}><Download className="h-4 w-4 mr-1.5" />Export</Button>
                <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => fire("Add Job")}>
                  <Plus className="h-4 w-4 mr-1.5" />Add Job
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <JobDetailsDialog
        row={detailsRow}
        open={!!detailsRow}
        onOpenChange={(o) => !o && setDetailsRow(null)}
      />
    </div>
  );
};

export default AAJobTracker;
