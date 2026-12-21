import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Bell, Check, CheckCircle2, Loader2, PenLine, Plus, Search, Send, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Job } from '@/types/job';
import { cn } from '@/lib/utils';
import {
  emptyEodDraft, eodDayLabel, eodJobTitle, eodPayload, eodProblems, newEodKey,
  type EodDraft, type EodJobNote, type EodJobStatus,
} from '@/lib/eodReport';

interface EODReminderProps {
  teamId: string;
  teamName: string;
  jobs: Job[];
  /** The End of Day form is open. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Teams that get the 18:00 reminder bar when today's report has not been sent. */
  reminderEnabled?: boolean;
  /** Open the form once (the link in the reminder alert). */
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
  /** Tells the caller whether today's report has been sent. */
  onSentChange?: (sent: boolean) => void;
}

// Plays a 2-tone alarm using Web Audio API (no asset required, works offline)
const playAlarm = () => {
  try {
    const ctx = new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const now = ctx.currentTime;
    [880, 660, 880, 660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.35, now + i * 0.45 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.45 + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.45);
      osc.stop(now + i * 0.45 + 0.4);
    });
    setTimeout(() => ctx.close().catch(() => {}), 3000);
  } catch (e) {
    console.warn('Alarm playback failed', e);
  }
};

const todayStrGMT = () => new Date().toISOString().slice(0, 10);

const readJson = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const FieldLabel = ({ step, children, hint }: { step: number; children: React.ReactNode; hint?: string }) => (
  <div className="mb-2 flex items-baseline gap-2">
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{step}</span>
    <span className="text-sm font-semibold text-foreground">{children}</span>
    {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
  </div>
);

export const EODReminder = ({
  teamId, teamName, jobs, open, onOpenChange, reminderEnabled = false, autoOpen = false, onAutoOpenHandled, onSentChange,
}: EODReminderProps) => {
  const { toast } = useToast();
  const today = todayStrGMT();
  const dismissKey = `eod-dismissed-${teamId}-${today}`;
  const submittedKey = `eod-submitted-${teamId}-${today}`;
  const draftKey = `eod-draft-${teamId}-${today}`;
  const nameKey = `eod-operative-${teamId}`;

  const [sent, setSent] = useState(() => localStorage.getItem(submittedKey) === '1');
  const [justSent, setJustSent] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickSearch, setPickSearch] = useState('');
  const alarmedRef = useRef(false);
  const hasLocalDraft = useRef(false);

  const [draft, setDraft] = useState<EodDraft>(() => {
    const saved = readJson<EodDraft>(draftKey);
    if (saved) {
      hasLocalDraft.current = true;
      return { ...emptyEodDraft(), ...saved };
    }
    return emptyEodDraft(localStorage.getItem(nameKey) || teamName);
  });

  // Whatever is typed stays on the phone until it is sent.
  useEffect(() => {
    try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* storage full: the form still works */ }
  }, [draft, draftKey]);

  useEffect(() => { onSentChange?.(sent); }, [sent, onSentChange]);

  // Today's report, if this team already sent one, so it can be changed.
  useEffect(() => {
    if (!teamId) return;
    let cancelled = false;
    supabase.functions
      .invoke('check-eod-submitted', { body: { teamId } })
      .then(({ data }) => {
        if (cancelled || !data?.submitted) return;
        setSent(true);
        localStorage.setItem(submittedKey, '1');
        const r = data.report;
        if (r && !hasLocalDraft.current) {
          setDraft({
            operativeName: r.operative_name || teamName,
            jobNotes: (r.job_notes || []).map((j: Omit<EodJobNote, 'key'>) => ({ ...j, key: newEodKey() })),
            generalNotes: r.general_notes || '',
            productivityIdeas: r.productivity_ideas || '',
            signedOffBy: r.signed_off_by || '',
          });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [teamId, teamName, submittedKey]);

  useEffect(() => {
    if (autoOpen && !sent) onOpenChange(true);
    if (autoOpen) onAutoOpenHandled?.();
  }, [autoOpen, sent, onOpenChange, onAutoOpenHandled]);

  // Reminder bar after 18:00 GMT while today's report is still to send.
  useEffect(() => {
    if (!reminderEnabled) return setShowBanner(false);
    const update = () => {
      const should = new Date().getUTCHours() >= 18 && !sent && localStorage.getItem(dismissKey) !== '1';
      setShowBanner(should);
      if (should && !alarmedRef.current) {
        alarmedRef.current = true;
        playAlarm();
      }
    };
    update();
    const i = setInterval(update, 30 * 1000);
    return () => clearInterval(i);
  }, [reminderEnabled, dismissKey, sent]);

  const problems = useMemo(() => eodProblems(draft), [draft]);
  const set = useCallback((patch: Partial<EodDraft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const setJob = (key: string, patch: Partial<EodJobNote>) =>
    setDraft((d) => ({ ...d, jobNotes: d.jobNotes.map((j) => (j.key === key ? { ...j, ...patch } : j)) }));
  const removeJob = (key: string) => setDraft((d) => ({ ...d, jobNotes: d.jobNotes.filter((j) => j.key !== key) }));

  const addJob = (job?: Job) => {
    const key = newEodKey();
    setDraft((d) => ({
      ...d,
      jobNotes: [...d.jobNotes, job
        ? { key, jobId: job.id, jobNumber: job.jobNumber, address: job.address || '', label: job.name || job.jobNumber, note: '', status: null }
        : { key, label: '', note: '', status: null }],
    }));
    setPicking(false);
    setPickSearch('');
    // Put the cursor in the new line so the note can be typed straight away.
    setTimeout(() => {
      const el = document.getElementById(job ? `eod-note-${key}` : `eod-label-${key}`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
    }, 60);
  };

  const pickList = useMemo(() => {
    const added = new Set(draft.jobNotes.map((j) => j.jobId).filter(Boolean));
    const q = pickSearch.trim().toLowerCase();
    const rank = (j: Job) => (j.isCompleted || j.status === 'complete' ? 1 : 0);
    return jobs
      .filter((j) => !q || `${j.jobNumber} ${j.name} ${j.address || ''}`.toLowerCase().includes(q))
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, 80)
      .map((j) => ({ job: j, added: added.has(j.id) }));
  }, [jobs, draft.jobNotes, pickSearch]);

  const handleSend = async () => {
    if (problems.length > 0) {
      setShowProblems(true);
      document.getElementById('eod-problems')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/submit-eod-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ teamId, ...eodPayload(draft) }),
      });
      if (!res.ok) throw new Error(res.status === 403 ? 'This phone is no longer signed in to a team.' : 'The office did not receive it.');
      localStorage.setItem(submittedKey, '1');
      localStorage.setItem(nameKey, draft.operativeName.trim());
      hasLocalDraft.current = true;
      setSent(true);
      setJustSent(true);
      setShowBanner(false);
      setShowProblems(false);
    } catch (e) {
      toast({
        title: 'EOD not sent',
        description: navigator.onLine
          ? `${e instanceof Error ? e.message : 'Something went wrong.'} Your report is saved on this phone — press Send again.`
          : 'No signal. Your report is saved on this phone — send it when you are back online.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => {
    setJustSent(false);
    setPicking(false);
    onOpenChange(false);
  };

  const signed = draft.signedOffBy.trim() !== '';
  const statusChip = (j: EodJobNote, status: EodJobStatus, label: string, onClass: string) => (
    <button
      type="button"
      aria-pressed={j.status === status}
      onClick={() => setJob(j.key, { status: j.status === status ? null : status })}
      className={cn(
        'h-10 flex-1 rounded-lg border text-sm font-semibold transition-colors',
        j.status === status ? onClass : 'border-border bg-background text-muted-foreground',
      )}
    >
      {j.status === status && <Check className="mr-1 inline h-4 w-4" />}
      {label}
    </button>
  );

  return (
    <>
      {showBanner && !open && (
        <div
          id="eod-banner"
          className="relative z-30 flex items-center gap-3 border-y-2 border-yellow-400 bg-red-600 px-4 py-3 text-white shadow-lg"
          role="alert"
          aria-live="assertive"
        >
          <Bell className="h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-tight">End of Day report due</p>
            <p className="text-xs opacity-90">It takes about a minute.</p>
          </div>
          <Button type="button" className="h-10 shrink-0 bg-yellow-400 font-bold text-red-900 hover:bg-yellow-300" onClick={() => onOpenChange(true)}>
            Fill in EOD
          </Button>
          <button
            type="button"
            onClick={() => { localStorage.setItem(dismissKey, '1'); setShowBanner(false); }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15"
            aria-label="Hide reminder"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[2147483646] flex flex-col bg-background safe-area-left safe-area-right" role="dialog" aria-label="End of Day report">
          {/* Top bar */}
          <div
            className="bg-gradient-to-r from-primary to-[hsl(38,92%,50%)] px-3 pb-3 text-primary-foreground shadow-md"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)' }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={picking ? () => setPicking(false) : close}
                className="flex h-11 items-center gap-1.5 rounded-full bg-black/25 px-4 text-sm font-semibold"
              >
                <ArrowLeft className="h-5 w-5" />
                {picking ? 'Back' : 'Close'}
              </button>
              <div className="min-w-0 flex-1 text-right">
                <h2 className="text-base font-bold leading-tight">{picking ? 'Add a job' : 'End of Day report'}</h2>
                <p className="truncate text-[11px] text-primary-foreground/80">{teamName}</p>
              </div>
            </div>
          </div>

          {justSent ? (
            /* ── Sent ── */
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                <CheckCircle2 className="h-11 w-11 text-emerald-600" />
              </div>
              <div>
                <p className="text-xl font-bold text-foreground">EOD sent</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  The office has your report for {eodDayLabel(new Date())}.
                </p>
              </div>
              <Button className="h-12 w-full max-w-xs text-base font-bold" onClick={close}>Done</Button>
              <button type="button" className="h-11 text-sm font-semibold text-primary underline-offset-4 hover:underline" onClick={() => setJustSent(false)}>
                Change today's report
              </button>
            </div>
          ) : picking ? (
            /* ── Choose a job ── */
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="border-b border-border bg-background p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={pickSearch}
                    onChange={(e) => setPickSearch(e.target.value)}
                    placeholder="Search job number or address"
                    className="h-12 pl-9 text-base"
                    aria-label="Search your jobs"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                <button
                  type="button"
                  onClick={() => addJob()}
                  className="mb-3 flex min-h-12 w-full items-center gap-2 rounded-xl border border-dashed border-primary/50 bg-background px-3 py-2 text-left text-sm font-semibold text-primary"
                >
                  <PenLine className="h-4 w-4 shrink-0" />
                  A job that is not on this list
                </button>
                {pickList.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No job matches that search.</p>
                ) : (
                  <ul className="overflow-hidden rounded-xl border border-border bg-background">
                    {pickList.map(({ job, added }) => (
                      <li key={job.id} className="border-b border-border last:border-b-0">
                        <button
                          type="button"
                          disabled={added}
                          onClick={() => addJob(job)}
                          className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">{eodJobTitle({ jobNumber: job.jobNumber, label: job.name })}</p>
                            {job.address && <p className="truncate text-xs text-muted-foreground">{job.address}</p>}
                          </div>
                          {added
                            ? <span className="text-xs font-semibold text-muted-foreground">Added</span>
                            : <Plus className="h-5 w-5 shrink-0 text-primary" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            /* ── The form ── */
            <>
              <div className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-xl space-y-3 p-3">
                  <section className="rounded-xl border border-border bg-background p-3 shadow-sm">
                    <div className="grid gap-3">
                      <div>
                        <label htmlFor="eod-operative" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Operative name</label>
                        <Input
                          id="eod-operative"
                          value={draft.operativeName}
                          onChange={(e) => set({ operativeName: e.target.value, signedOffBy: '' })}
                          placeholder="Your name"
                          maxLength={120}
                          autoComplete="name"
                          className="h-12 text-base font-semibold"
                        />
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Date</p>
                        <p className="flex h-12 items-center rounded-md border border-border bg-muted/50 px-3 text-base font-semibold text-foreground">
                          {eodDayLabel(new Date())}
                        </p>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-border bg-background p-3 shadow-sm">
                    <FieldLabel step={1} hint={draft.jobNotes.length > 0 ? `${draft.jobNotes.length} added` : undefined}>Jobs today</FieldLabel>
                    <div className="space-y-2">
                      {draft.jobNotes.map((j) => (
                        <div key={j.key} className="rounded-lg border border-border bg-muted/30 p-2.5">
                          <div className="mb-2 flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              {j.jobId ? (
                                <>
                                  <p className="truncate text-sm font-bold text-foreground">{eodJobTitle(j)}</p>
                                  {j.address && <p className="truncate text-xs text-muted-foreground">{j.address}</p>}
                                </>
                              ) : (
                                <Input
                                  id={`eod-label-${j.key}`}
                                  value={j.label}
                                  onChange={(e) => setJob(j.key, { label: e.target.value })}
                                  placeholder="Job number or address"
                                  maxLength={300}
                                  aria-label="Job number or address"
                                  className="h-11 text-base font-semibold"
                                />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeJob(j.key)}
                              aria-label={`Remove ${eodJobTitle(j)}`}
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <label htmlFor={`eod-description-${j.key}`} className="mb-1 block text-sm font-semibold">Description</label>
                          <p className="mb-1 text-xs text-muted-foreground">What was this job about?</p>
                          <Textarea
                            id={`eod-description-${j.key}`}
                            value={j.description || ''}
                            onChange={(e) => setJob(j.key, { description: e.target.value })}
                            placeholder="e.g. Replace the entrance fire door"
                            maxLength={4000}
                            className="mb-3 min-h-[72px] bg-background text-base"
                          />
                          <p className="mb-1 text-sm font-semibold">Status</p>
                          <p className="mb-1 text-xs text-muted-foreground">Is this job finished or still open?</p>
                          <div className="mb-3 flex gap-2" role="group" aria-label={`Status for ${eodJobTitle(j)}`}>
                            {statusChip(j, 'finished', 'Finished', 'border-emerald-600 bg-emerald-600 text-white')}
                            {statusChip(j, 'not_finished', 'Not finished', 'border-amber-500 bg-amber-500 text-white')}
                          </div>
                          <label htmlFor={`eod-note-${j.key}`} className="mb-1 block text-sm font-semibold">Work carried out</label>
                          <p className="mb-1 text-xs text-muted-foreground">Briefly say what you did today.</p>
                          <Textarea
                            id={`eod-note-${j.key}`}
                            value={j.note}
                            onChange={(e) => setJob(j.key, { note: e.target.value })}
                            placeholder="e.g. Hung the door and fitted the closer"
                            maxLength={4000}
                            className="mb-3 min-h-[72px] bg-background text-base"
                          />
                          <label htmlFor={`eod-next-${j.key}`} className="mb-1 block text-sm font-semibold">Next step</label>
                          <p className="mb-1 text-xs text-muted-foreground">What needs to happen next, and who needs to help?</p>
                          <Textarea
                            id={`eod-next-${j.key}`}
                            value={j.nextStep || ''}
                            onChange={(e) => setJob(j.key, { nextStep: e.target.value })}
                            placeholder="e.g. Return tomorrow once the seals arrive"
                            maxLength={4000}
                            className="mb-3 min-h-[72px] bg-background text-base"
                          />
                          <label htmlFor={`eod-outstanding-${j.key}`} className="mb-1 block text-sm font-semibold">Outstanding works</label>
                          <p className="mb-1 text-xs text-muted-foreground">List any work still to be completed. Leave blank if none.</p>
                          <Textarea
                            id={`eod-outstanding-${j.key}`}
                            value={j.outstandingWorks || ''}
                            onChange={(e) => setJob(j.key, { outstandingWorks: e.target.value })}
                            placeholder="e.g. Fit intumescent seals and complete final checks"
                            maxLength={4000}
                            className="min-h-[72px] bg-background text-base"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setPicking(true)}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary/50 text-sm font-bold text-primary active:bg-primary/10"
                      >
                        <Plus className="h-5 w-5" />
                        {draft.jobNotes.length === 0 ? 'Add a job' : 'Add another job'}
                      </button>
                    </div>
                  </section>

                  <section className="rounded-xl border border-border bg-background p-3 shadow-sm">
                    <FieldLabel step={2}>General notes about the day</FieldLabel>
                    <Textarea
                      value={draft.generalNotes}
                      onChange={(e) => set({ generalNotes: e.target.value })}
                      placeholder="Anything the office should know: access, materials, delays, tenants…"
                      aria-label="General notes about the day"
                      maxLength={8000}
                      className="min-h-[96px] text-base"
                    />
                  </section>

                  <section className="rounded-xl border border-border bg-background p-3 shadow-sm">
                    <FieldLabel step={3} hint="optional">Ideas on increasing productivity</FieldLabel>
                    <Textarea
                      value={draft.productivityIdeas}
                      onChange={(e) => set({ productivityIdeas: e.target.value })}
                      placeholder="What would make tomorrow quicker or easier?"
                      aria-label="Ideas on increasing productivity"
                      maxLength={8000}
                      className="min-h-[72px] text-base"
                    />
                  </section>

                  <section className="rounded-xl border border-border bg-background p-3 shadow-sm">
                    <FieldLabel step={4}>Signed off by team member</FieldLabel>
                    {signed ? (
                      <div className="flex min-h-12 items-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-50 px-3 py-2 dark:bg-emerald-900/20">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        <p className="min-w-0 flex-1 truncate text-sm">
                          Signed off by <span className="font-bold">{draft.signedOffBy}</span>
                        </p>
                        <button type="button" className="h-10 px-2 text-xs font-semibold text-muted-foreground underline" onClick={() => set({ signedOffBy: '' })}>
                          Undo
                        </button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={draft.operativeName.trim() === ''}
                        onClick={() => set({ signedOffBy: draft.operativeName.trim() })}
                        className="h-12 w-full justify-center gap-2 border-2 text-base font-bold"
                      >
                        <PenLine className="h-5 w-5" />
                        <span className="truncate">Sign off as {draft.operativeName.trim() || 'your name'}</span>
                      </Button>
                    )}
                  </section>

                  {showProblems && problems.length > 0 && (
                    <ul id="eod-problems" role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium text-destructive">
                      {problems.map((p) => <li key={p}>{p}</li>)}
                    </ul>
                  )}
                </div>
              </div>

              <div className="border-t border-border bg-background p-3 safe-area-bottom">
                <div className="mx-auto max-w-xl">
                  <Button
                    type="button"
                    onClick={handleSend}
                    disabled={submitting}
                    className="h-14 w-full gap-2 text-base font-bold"
                  >
                    {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                    {submitting ? 'Sending…' : sent ? 'Send updated EOD' : 'Send EOD'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};
