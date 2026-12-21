import { useMemo, useState } from 'react';
import { Award, Camera, Check, ChevronRight, ChevronUp, Plus, Search, StickyNote, Users, Wrench } from 'lucide-react';
import { Job } from '@/types/job';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { BookedDateCell } from './BookedDateCell';
import { HighlightText } from './HighlightText';
import { certificatesOf, withoutCertificates } from '@/lib/certificates';
import { filterSubJobs, subJobState, summariseSubJobs, type SubJobFilter } from '@/lib/subJobs';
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
  onBookedDateChange, onBookingNotesChange, onAdd, onCollapse,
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

  return (
    <div className="sticky left-0 w-full max-w-[1180px] border-l-4 border-l-warning/70 bg-muted/20" onClick={(e) => e.stopPropagation()}>
      {/* Summary and tools */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 border-b border-border/60">
        <button
          type="button"
          onClick={onCollapse}
          className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-primary"
          aria-label={`Hide ${label}s of ${parent.jobNumber}`}
        >
          <ChevronUp className="w-3.5 h-3.5" />
          {summary.total} {plural}
        </button>
        <div className="flex items-center gap-2" aria-label={`${summary.done} of ${summary.total} done`}>
          <div className="h-1.5 w-28 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-success transition-all" style={{ width: `${summary.percentDone}%` }} />
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {summary.done} done · {summary.booked} booked · {summary.toBook} to book
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {summary.total > 5 && (
            <div className="inline-flex rounded-md border border-border overflow-hidden" role="group" aria-label={`Show ${label}s`}>
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    'px-2 py-1 text-[11px] font-medium border-l border-border first:border-l-0 transition-colors',
                    filter === f.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {f.label} <span className="tabular-nums opacity-80">{counts[f.key]}</span>
                </button>
              ))}
            </div>
          )}
          {summary.total > 8 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Find a ${label}`}
                aria-label={`Find a ${label} in ${parent.jobNumber}`}
                className="h-7 w-40 pl-7 text-xs"
              />
            </div>
          )}
          {!readOnly && onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40"
            >
              <Plus className="w-3 h-3" /> Add {label}
            </button>
          )}
        </div>
      </div>

      {/* One short line per sub-job */}
      <div className="max-h-[420px] overflow-y-auto">
        {!readOnly && shown.length > 1 && (
          <label className="flex items-center gap-3 px-3 py-1 text-[11px] text-muted-foreground border-b border-border/40 cursor-pointer">
            <Checkbox
              checked={allShownSelected}
              onCheckedChange={(v) => onSelectMany(shownIds, v === true)}
              aria-label={`Select all ${shown.length} ${label}s shown`}
            />
            Select all {shown.length} shown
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
                'inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[11px] tabular-nums transition-colors hover:bg-muted',
                active ? 'text-foreground font-semibold' : 'text-muted-foreground/60 hover:text-foreground',
              );
              return (
                <li
                  key={door.id}
                  data-testid="sub-job-line"
                  className={cn(
                    'grid grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[auto_minmax(0,1fr)_150px_130px_auto_auto] items-center gap-x-3 gap-y-1 px-3 py-1.5 min-h-[40px] cursor-pointer hover:bg-muted/40',
                    selectedIds.has(door.id) && 'bg-primary/5',
                  )}
                  onClick={() => onOpen(door)}
                >
                  <div onClick={(e) => e.stopPropagation()} className="flex items-center">
                    {readOnly ? <span className="w-4" /> : (
                      <Checkbox checked={selectedIds.has(door.id)} onCheckedChange={() => onToggleSelect(door.id)} aria-label={`Select ${door.jobNumber}`} />
                    )}
                  </div>
                  <div className="min-w-0 flex items-baseline gap-2">
                    <span className="font-mono text-[10px] font-bold text-primary flex-shrink-0" title={`#${door.jobNumber}`}>{shortNumber(door.jobNumber)}</span>
                    <span className={cn('text-sm font-medium truncate flex-shrink-0 max-w-[45%]', state === 'done' ? 'text-muted-foreground' : 'text-foreground')}>
                      <HighlightText text={door.name} highlight={searchTerm || text} />
                    </span>
                    {description && (
                      <span className="text-xs text-muted-foreground truncate min-w-0" title={description.slice(0, 400)}>
                        <HighlightText text={description.slice(0, 160)} highlight={searchTerm || text} />
                      </span>
                    )}
                  </div>
                  <div className="hidden md:block min-w-0" onClick={(e) => e.stopPropagation()}>
                    {teamsAssigned.length > 0 ? (
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => onAssignTeam(door)}
                        className="inline-flex items-center gap-1.5 max-w-full text-xs font-medium text-foreground hover:text-primary"
                        title={readOnly ? undefined : 'Change team'}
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
                        className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40"
                      >
                        <Users className="w-3 h-3" /> Assign
                      </button>
                    )}
                  </div>
                  <div className="hidden md:block" onClick={(e) => e.stopPropagation()}>
                    {state === 'done' ? (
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
                    )}
                  </div>
                  <div className="hidden md:flex items-center" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className={tool(photoCount > 0)} onClick={() => onOpen(door, 'attachments')} aria-label="Photos" title="Before and after photos">
                      <Camera className="w-3.5 h-3.5" />{photoCount || ''}
                    </button>
                    <button type="button" className={tool(certCount > 0)} onClick={() => onOpen(door, 'attachments')} aria-label="Certificates" title="Certificates">
                      <Award className="w-3.5 h-3.5" />{certCount || ''}
                    </button>
                    <button type="button" className={tool(sorCount > 0)} onClick={() => onOpen(door, 'works')} aria-label="SOR codes" title="Works and SOR codes">
                      <Wrench className="w-3.5 h-3.5" />{sorCount || ''}
                    </button>
                    <button type="button" className={tool(hasNotes)} onClick={() => onOpen(door, 'details')} aria-label="Notes" title="Description and notes">
                      <StickyNote className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
