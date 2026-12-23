import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Award, Camera, Check, ChevronRight, ChevronUp, Plus, Search, StickyNote, Users, Wrench, X } from 'lucide-react';
import { Job } from '@/types/job';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { BookedDateCell } from './BookedDateCell';
import { HighlightText } from './HighlightText';
import { certificatesOf, withoutCertificates } from '@/lib/certificates';
import { filterSubJobs, subJobState, summariseSubJobs, type SubJobFilter } from '@/lib/subJobs';
import { isNonAccessJob, nonAccessReasonOf } from '@/lib/nonAccess';
import type { JobDetailsTab } from './JobDetailsModal';

interface SubJobPanelProps {
  parent: Job;
  /** The sub-jobs of `parent`, already in order. */
  subJobs: Job[];
  /** Singular word for one sub-job, e.g. "door". */
  label: string;
  readOnly?: boolean;
  searchTerm?: string;
  selectedIds: Set<string>;
  onToggleSelect: (jobId: string) => void;
  onSelectMany: (jobIds: string[], selected: boolean) => void;
  onOpen: (job: Job, tab?: JobDetailsTab) => void;
  onAssignTeam: (job: Job) => void;
  getTeamColor: (teamName: string | null) => string | undefined;
  onBookedDateChange: (job: Job, date: Date | null) => void;
  onBookingNotesChange: (job: Job, notes: string) => void;
  /** Assign or change the team of several sub-jobs at once. */
  onAssignMany?: (jobIds: string[]) => void;
  onAdd?: () => void;
  onCollapse: () => void;
}

const FILTERS: { key: SubJobFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'toBook', label: 'To book' },
  { key: 'booked', label: 'Booked' },
  { key: 'done', label: 'Done' },
];

/**
 * The sub-jobs of one main job as a compact list: one short line each, inside
 * a panel that scrolls on its own, so a job with 30 doors takes no more room
 * than a few ordinary rows.
 */
export const SubJobPanel = ({
  parent, subJobs, label, readOnly = false, searchTerm = '', selectedIds,
  onToggleSelect, onSelectMany, onOpen, onAssignTeam, getTeamColor,
  onBookedDateChange, onBookingNotesChange, onAssignMany, onAdd, onCollapse,
}: SubJobPanelProps) => {
  const [filter, setFilter] = useState<SubJobFilter>('all');
  const [text, setText] = useState('');
  const summary = useMemo(() => summariseSubJobs(subJobs), [subJobs]);
  const shown = useMemo(() => filterSubJobs(subJobs, filter, text), [subJobs, filter, text]);
  const plural = `${label}${summary.total === 1 ? '' : 's'}`;
  const counts: Record<SubJobFilter, number> = { all: summary.total, toBook: summary.toBook, booked: summary.booked, done: summary.done };
  const shownIds = shown.map((j) => j.id);
  const allShownSelected = shownIds.length > 0 && shownIds.every((id) => selectedIds.has(id));
  const prefix = `${parent.jobNumber}-`.toLowerCase();
  const shortNumber = (n: string) => (n.toLowerCase().startsWith(prefix) ? n.slice(prefix.length) : n);
  const selectedHere = subJobs.filter((j) => selectedIds.has(j.id)).map((j) => j.id);

  // The panel is as wide as the part of the job list that is on screen, not as
  // wide as the table, so on a phone it fits the screen and never scrolls sideways.
  const rootRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest('[data-job-list-scroll]');
    if (!scroller) return;
    // room on screen, less whatever sits to the left of the panel's own cell
    const measure = () => {
      const cell = rootRef.current?.parentElement;
      const inset = cell ? Math.max(0, cell.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft) : 0;
      setWidth(Math.floor(scroller.clientWidth - inset));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);
  const panelWidth = width ? Math.min(1180, width) : undefined;
  /** Narrow screens get two-line entries with finger-sized buttons. */
  const narrow = !!panelWidth && panelWidth < 760;

  return (
    <div
      ref={rootRef}
      data-testid="sub-job-panel"
      className="sticky left-0 w-full max-w-[1180px] border-l-4 border-l-warning/70 bg-muted/20"
      style={panelWidth ? { width: panelWidth } : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Summary and tools */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 border-b border-border/60">
        <button
          type="button"
          onClick={onCollapse}
          className={cn('inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary', narrow ? 'min-h-[44px] text-sm' : 'text-xs')}
          aria-label={`Hide ${label}s of ${parent.jobNumber}`}
        >
          <ChevronUp className="w-3.5 h-3.5" />
          {summary.total} {plural}
        </button>
        <div className="flex items-center gap-2" aria-label={`${summary.done} of ${summary.total} done`}>
          <div className={cn('h-1.5 rounded-full bg-muted overflow-hidden', narrow ? 'w-16' : 'w-28')}>
            <div className="h-full rounded-full bg-success transition-all" style={{ width: `${summary.percentDone}%` }} />
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {summary.done} done · {summary.booked} booked · {summary.toBook} to book
          </span>
        </div>
        <div className={cn('flex flex-wrap items-center gap-2', narrow ? 'w-full' : 'ml-auto')}>
          {summary.total > 5 && (
            <div className={cn('rounded-md border border-border overflow-hidden', narrow ? 'grid grid-cols-4 w-full' : 'inline-flex')} role="group" aria-label={`Show ${label}s`}>
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    'px-2 font-medium border-l border-border first:border-l-0 transition-colors whitespace-nowrap',
                    narrow ? 'min-h-[40px] text-xs' : 'py-1 text-[11px]',
                    filter === f.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {f.label} <span className="tabular-nums opacity-80">{counts[f.key]}</span>
                </button>
              ))}
            </div>
          )}
          {summary.total > 8 && (
            <div className={cn('relative', narrow && 'flex-1 min-w-0')}>
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Find a ${label}`}
                aria-label={`Find a ${label} in ${parent.jobNumber}`}
                className={cn('pl-7', narrow ? 'h-10 w-full text-sm' : 'h-7 w-40 text-xs')}
              />
            </div>
          )}
          {!readOnly && onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40 whitespace-nowrap',
                narrow ? 'h-10 text-xs px-3' : 'py-1 text-[11px]',
              )}
            >
              <Plus className="w-3 h-3" /> Add {label}
            </button>
          )}
        </div>
      </div>

      {/* One short line per sub-job */}
      <div className={cn('overflow-y-auto overscroll-contain', narrow ? 'max-h-[min(65vh,560px)]' : 'max-h-[420px]')}>
        {!readOnly && shown.length > 1 && (
          <label className={cn('flex items-center gap-3 px-3 text-muted-foreground border-b border-border/40 cursor-pointer', narrow ? 'min-h-[44px] text-xs' : 'py-1 text-[11px]')}>
            <Checkbox
              checked={allShownSelected}
              onCheckedChange={(v) => onSelectMany(shownIds, v === true)}
              aria-label={`Select all ${shown.length} ${label}s shown`}
            />
            Select all {shown.length} shown
            {!narrow && <span className="text-muted-foreground/70">· tick {label}s to give them all to a team at once</span>}
          </label>
        )}
        {shown.length === 0 ? (
          <p className="px-3 py-4 text-xs text-muted-foreground">No {label}s match.</p>
        ) : (
          <ul className="divide-y divide-border/40">
            {shown.map((door) => {
              const state = subJobState(door);
              const files = door.attachments || [];
              const photoCount = withoutCertificates(files).filter((a) => a.type === 'image').length;
              const certCount = certificatesOf(files).length;
              const sorCount = (door.workItems?.length || 0) + (door.additionalWorks?.length || 0);
              const hasNotes = !!(door.privateNotes || door.progressNotes);
              const description = door.description || door.summaryOfWorks || '';
              const teamsAssigned = [door.team, door.team2].filter(Boolean) as string[];
              const tool = (active: boolean) => cn(
                'inline-flex items-center justify-center gap-0.5 rounded text-[11px] tabular-nums transition-colors hover:bg-muted',
                narrow ? 'min-w-[36px] h-10 px-1' : 'px-1.5 py-1',
                active ? 'text-foreground font-semibold' : 'text-muted-foreground/60 hover:text-foreground',
              );
              const checkbox = readOnly ? <span className="w-4" /> : (
                <Checkbox checked={selectedIds.has(door.id)} onCheckedChange={() => onToggleSelect(door.id)} aria-label={`Select ${door.jobNumber}`} />
              );
              const teamControl = teamsAssigned.length > 0 ? (
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onAssignTeam(door)}
                  className={cn(
                    'inline-flex items-center gap-1.5 max-w-full text-xs font-medium text-foreground hover:text-primary',
                    narrow && 'min-h-[40px] rounded-md border border-border px-2.5',
                  )}
                  title={readOnly ? undefined : 'Change team'}
                  aria-label={`Change team of ${door.jobNumber}: ${teamsAssigned.join(' + ')}`}
                >
                  <span className="w-2 h-2 rounded-full flex-shrink-0 bg-muted-foreground" style={{ backgroundColor: getTeamColor(teamsAssigned[0]) }} />
                  <span className="truncate">{teamsAssigned.join(' + ')}</span>
                </button>
              ) : readOnly ? (
                <span className="text-xs text-muted-foreground">No team</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onAssignTeam(door)}
                  aria-label={`Assign a team to ${door.jobNumber}`}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md border border-dashed border-border font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40',
                    narrow ? 'min-h-[40px] px-2.5 text-xs' : 'px-1.5 py-0.5 text-[11px]',
                  )}
                >
                  <Users className="w-3 h-3" /> Assign
                </button>
              );
              const dateControl = state === 'done' ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-success/15 text-success px-1.5 py-0.5 text-[11px] font-semibold">
                  <Check className="w-3 h-3" /> Done
                </span>
              ) : (
                <BookedDateCell
                  bookedDate={door.bookedDate}
                  bookingNotes={door.bookingNotes || ''}
                  teamName={door.team}
                  isFlexible={door.isFlexibleBooking}
                  onDateChange={(date) => onBookedDateChange(door, date)}
                  onNotesChange={(notes) => onBookingNotesChange(door, notes)}
                />
              );
              const tools = (
                <>
                  {(!narrow || photoCount > 0) && <button type="button" className={tool(photoCount > 0)} onClick={() => onOpen(door, 'attachments')} aria-label="Photos" title="Before and after photos">
                    <Camera className="w-3.5 h-3.5" />{photoCount || ''}
                  </button>}
                  {(!narrow || certCount > 0) && <button type="button" className={tool(certCount > 0)} onClick={() => onOpen(door, 'attachments')} aria-label="Certificates" title="Certificates">
                    <Award className="w-3.5 h-3.5" />{certCount || ''}
                  </button>}
                  {(!narrow || sorCount > 0) && <button type="button" className={tool(sorCount > 0)} onClick={() => onOpen(door, 'works')} aria-label="SOR codes" title="Works and SOR codes">
                    <Wrench className="w-3.5 h-3.5" />{sorCount || ''}
                  </button>}
                  {(!narrow || hasNotes) && <button type="button" className={tool(hasNotes)} onClick={() => onOpen(door, 'details')} aria-label="Notes" title="Description and notes">
                    <StickyNote className="w-3.5 h-3.5" />
                  </button>}
                </>
              );

              if (narrow) {
                return (
                  <li
                    key={door.id}
                    data-testid="sub-job-line"
                    className={cn('px-3 py-2 cursor-pointer active:bg-muted/40', selectedIds.has(door.id) && 'bg-primary/5')}
                    onClick={() => onOpen(door)}
                  >
                    <div className="flex items-center gap-2 min-h-[36px]">
                      <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-center w-9 h-9 -ml-2 flex-shrink-0">{checkbox}</div>
                      <span className="font-mono text-[11px] font-bold text-primary flex-shrink-0" title={`#${door.jobNumber}`}>{shortNumber(door.jobNumber)}</span>
                      {door.isVariation && <span className="flex-shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Variation</span>}
                      {isNonAccessJob(door) && <span className="flex-shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white" title={nonAccessReasonOf(door) || 'Non-Access'}>Non Access</span>}
                      <span className={cn('min-w-0 flex-1 text-sm font-semibold truncate', state === 'done' ? 'text-muted-foreground' : 'text-foreground')}>
                        <HighlightText text={door.name} highlight={searchTerm || text} />
                      </span>
                      <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" aria-hidden />
                    </div>
                    {description && (
                      <p className="pl-9 text-xs text-muted-foreground truncate">
                        <HighlightText text={description.slice(0, 120)} highlight={searchTerm || text} />
                      </p>
                    )}
                    <div className="pl-9 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5" onClick={(e) => e.stopPropagation()}>
                      <div className="min-w-0 max-w-[55%]">{teamControl}</div>
                      <div className="flex-shrink-0">{dateControl}</div>
                      <div className="ml-auto flex items-center">{tools}</div>
                    </div>
                  </li>
                );
              }

              return (
                <li
                  key={door.id}
                  data-testid="sub-job-line"
                  className={cn(
                    'grid grid-cols-[auto_minmax(0,1fr)_150px_130px_auto_auto] items-center gap-x-3 gap-y-1 px-3 py-1.5 min-h-[40px] cursor-pointer hover:bg-muted/40',
                    selectedIds.has(door.id) && 'bg-primary/5',
                  )}
                  onClick={() => onOpen(door)}
                >
                  <div onClick={(e) => e.stopPropagation()} className="flex items-center">{checkbox}</div>
                  <div className="min-w-0 flex items-baseline gap-2">
                    <span className="font-mono text-[10px] font-bold text-primary flex-shrink-0" title={`#${door.jobNumber}`}>{shortNumber(door.jobNumber)}</span>
                    {door.isVariation && <span className="flex-shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Variation</span>}
                    {isNonAccessJob(door) && <span className="flex-shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white" title={nonAccessReasonOf(door) || 'Non-Access'}>Non Access</span>}
                    <span className={cn('text-sm font-medium truncate flex-shrink-0 max-w-[45%]', state === 'done' ? 'text-muted-foreground' : 'text-foreground')}>
                      <HighlightText text={door.name} highlight={searchTerm || text} />
                    </span>
                    {description && (
                      <span className="text-xs text-muted-foreground truncate min-w-0" title={description.slice(0, 400)}>
                        <HighlightText text={description.slice(0, 160)} highlight={searchTerm || text} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0" onClick={(e) => e.stopPropagation()}>{teamControl}</div>
                  <div onClick={(e) => e.stopPropagation()}>{dateControl}</div>
                  <div className="flex items-center" onClick={(e) => e.stopPropagation()}>{tools}</div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden />
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {/* Several ticked: give them to a team, or move them to another team, in one go */}
      {!readOnly && onAssignMany && selectedHere.length > 0 && (
        <div data-testid="sub-job-selection-bar" className="flex flex-wrap items-center gap-2 border-t border-primary/30 bg-primary/10 px-3 py-2">
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {selectedHere.length} {label}{selectedHere.length === 1 ? '' : 's'} ticked
          </span>
          <button
            type="button"
            onClick={() => onAssignMany(selectedHere)}
            className={cn(
              'ml-auto inline-flex items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90',
              narrow ? 'h-11' : 'h-8',
            )}
          >
            <Users className="w-4 h-4" /> Assign or change team
          </button>
          <button
            type="button"
            onClick={() => onSelectMany(selectedHere, false)}
            aria-label="Untick all"
            className={cn('inline-flex items-center gap-1 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground hover:text-foreground', narrow ? 'h-11' : 'h-8')}
          >
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        </div>
      )}
    </div>
  );
};
