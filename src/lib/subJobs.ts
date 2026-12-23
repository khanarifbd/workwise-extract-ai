// Sub-jobs: a job can hold any number of full jobs underneath it (for example
// one job per door at an address). A sub-job is an ordinary job row whose
// `parentJobId` names the job it sits under.

type Row = { id: string; jobNumber: string; parentJobId?: string | null };

const naturalCompare = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Split a list into the rows shown at the top level and the sub-jobs under
 *  each of them. Top-level order is kept; sub-jobs are in job-number order.
 *  A sub-job whose main job is not in the list (filtered out by a search or a
 *  tab) is shown at the top level so it can never disappear. */
/** What one sub-job is called in a category: "door" in FRA DOORS, "action"
 *  in FRA ACTION, otherwise the fallback. */
export function subJobWordFor(category: { slug?: string; name?: string } | null | undefined, fallback = 'sub-job'): string {
  const text = `${category?.slug ?? ''} ${category?.name ?? ''}`.toLowerCase();
  if (text.includes('door')) return 'door';
  if (text.includes('action')) return 'action';
  if (text.includes('window')) return 'window';
  return fallback;
}

export function groupSubJobs<T extends Row>(jobs: T[]): { topLevel: T[]; childrenOf: Map<string, T[]> } {
  const ids = new Set(jobs.map((j) => j.id));
  const topLevel: T[] = [];
  const childrenOf = new Map<string, T[]>();
  for (const job of jobs) {
    const parentId = job.parentJobId;
    if (parentId && parentId !== job.id && ids.has(parentId)) {
      const list = childrenOf.get(parentId);
      if (list) list.push(job);
      else childrenOf.set(parentId, [job]);
    } else {
      topLevel.push(job);
    }
  }
  childrenOf.forEach((list) => list.sort((a, b) => naturalCompare(a.jobNumber, b.jobNumber)));
  return { topLevel, childrenOf };
}

/** The rows to draw, in order: each top-level job followed by its sub-jobs
 *  when it is expanded. */
export function flattenSubJobs<T extends Row>(
  topLevel: T[],
  childrenOf: Map<string, T[]>,
  isExpanded: (id: string) => boolean,
): T[] {
  const out: T[] = [];
  for (const job of topLevel) {
    out.push(job);
    if (isExpanded(job.id)) out.push(...(childrenOf.get(job.id) ?? []));
  }
  return out;
}

/** Job number for the next sub-job of `parentNumber`: the main job's number
 *  plus -S01, -S02 ... never reusing a number already taken. */
export function nextSubJobNumber(parentNumber: string, existingNumbers: string[]): string {
  const prefix = `${parentNumber}-S`.toLowerCase();
  let max = 0;
  for (const n of existingNumbers) {
    const lower = (n || '').toLowerCase();
    if (!lower.startsWith(prefix)) continue;
    const num = Number.parseInt(lower.slice(prefix.length), 10);
    if (Number.isFinite(num) && num > max) max = num;
  }
  return `${parentNumber}-S${String(max + 1).padStart(2, '0')}`;
}

type ProgressRow = { status?: string | null; isCompleted?: boolean | null; bookedDate?: unknown };

export type SubJobState = 'done' | 'booked' | 'toBook';
export type SubJobFilter = 'all' | SubJobState;

/** Where a sub-job stands: finished, booked in, or still waiting for a date. */
export function subJobState(job: ProgressRow): SubJobState {
  if (job.status === 'complete' || job.isCompleted) return 'done';
  return job.bookedDate ? 'booked' : 'toBook';
}

/** Counts for the summary line of a main job. Every sub-job is in exactly one group. */
export function summariseSubJobs(jobs: ProgressRow[]): { total: number; done: number; booked: number; toBook: number; percentDone: number } {
  const counts = { done: 0, booked: 0, toBook: 0 };
  for (const job of jobs) counts[subJobState(job)] += 1;
  const total = jobs.length;
  return { total, ...counts, percentDone: total ? Math.round((counts.done / total) * 100) : 0 };
}

/** The sub-jobs to list for a chosen group and a typed search (number, name, description or team). */
export function filterSubJobs<T extends ProgressRow & { jobNumber: string; name?: string | null; description?: string | null; team?: string | null; team2?: string | null }>(
  jobs: T[],
  filter: SubJobFilter,
  text = '',
): T[] {
  const term = text.trim().toLowerCase();
  return jobs.filter((job) => {
    if (filter !== 'all' && subJobState(job) !== filter) return false;
    if (!term) return true;
    return [job.jobNumber, job.name, job.description, job.team, job.team2].some((v) => (v || '').toLowerCase().includes(term));
  });
}

/**
 * The jobs a list should draw so that sub-jobs always sit under their main job.
 * `matched` is what the tab, filters and search let through; `all` is every job
 * of the category.
 *  - A matching sub-job brings its main job in as the heading it sits under.
 *  - With `includeAllSubJobs` (the main job list), every main job shown carries
 *    all of its sub-jobs, whatever their state, so its counts are complete.
 */
export function withMainJobs<T extends Row>(matched: T[], all: T[], includeAllSubJobs: boolean): T[] {
  const byId = new Map(all.map((j) => [j.id, j] as const));
  const seen = new Set<string>();
  const out: T[] = [];
  const push = (job: T) => { if (!seen.has(job.id)) { seen.add(job.id); out.push(job); } };
  for (const job of matched) {
    const parent = job.parentJobId && job.parentJobId !== job.id ? byId.get(job.parentJobId) : undefined;
    if (parent) push(parent);
    push(job);
  }
  if (includeAllSubJobs) {
    for (const job of all) {
      if (job.parentJobId && job.parentJobId !== job.id && seen.has(job.parentJobId)) push(job);
    }
  }
  return out;
}

/** The main job's number, read from a sub-job number such as `BAS-1001-S07`. */
export const mainJobNumberOf = (subJobNumber: string): string => subJobNumber.replace(/-[SV]\d+$/i, '');

/** The short part of a sub-job number: `S07` for `BAS-1001-S07`. */
export const shortSubJobNumber = (subJobNumber: string): string => {
  const match = subJobNumber.match(/-([SV]\d+)$/i);
  return match ? match[1].toUpperCase() : subJobNumber;
};

/**
 * The variations (extra work a team added from the phone) that belong with a
 * job: those filed under the same main job, leaving out the job itself.
 */
export function variationsOf<T extends Row & { isVariation?: boolean | null }>(job: T, all: T[]): T[] {
  const mainId = job.parentJobId || job.id;
  return all
    .filter((j) => j.isVariation && j.id !== job.id && j.parentJobId === mainId)
    .sort((a, b) => naturalCompare(a.jobNumber, b.jobNumber));
}

export type PhoneListItem<T> =
  | { kind: 'job'; job: T }
  | { kind: 'group'; parentId: string; parentNumber: string; jobs: T[] };

/**
 * How a phone lists jobs: sub-jobs that share a main job fold into one card for
 * that address, placed where the first of them stood. A team that has only one
 * sub-job of an address sees it as an ordinary job card.
 */
export function groupForPhone<T extends Row>(jobs: T[]): PhoneListItem<T>[] {
  const byParent = new Map<string, T[]>();
  for (const job of jobs) {
    if (!job.parentJobId || job.parentJobId === job.id) continue;
    const list = byParent.get(job.parentJobId);
    if (list) list.push(job);
    else byParent.set(job.parentJobId, [job]);
  }
  const placed = new Set<string>();
  const out: PhoneListItem<T>[] = [];
  for (const job of jobs) {
    const siblings = job.parentJobId ? byParent.get(job.parentJobId) : undefined;
    if (!siblings || siblings.length < 2) {
      out.push({ kind: 'job', job });
    } else if (!placed.has(job.parentJobId!)) {
      placed.add(job.parentJobId!);
      const ordered = [...siblings].sort((a, b) => naturalCompare(a.jobNumber, b.jobNumber));
      out.push({ kind: 'group', parentId: job.parentJobId!, parentNumber: mainJobNumberOf(ordered[0].jobNumber), jobs: ordered });
    }
  }
  return out;
}

type UploadRow = { id: string; uploadBatchId?: string | null; listPosition?: number | null };

/**
 * Jobs that came from one upload, kept together in the order of the uploaded
 * list. The upload sits where its first job stood; every other job keeps its
 * place.
 */
export function inUploadOrder<T extends UploadRow>(jobs: T[]): T[] {
  const byUpload = new Map<string, T[]>();
  for (const job of jobs) {
    if (!job.uploadBatchId || job.listPosition == null) continue;
    const list = byUpload.get(job.uploadBatchId);
    if (list) list.push(job);
    else byUpload.set(job.uploadBatchId, [job]);
  }
  if (!byUpload.size) return jobs;
  const placed = new Set<string>();
  const out: T[] = [];
  for (const job of jobs) {
    const group = job.uploadBatchId && job.listPosition != null ? byUpload.get(job.uploadBatchId) : undefined;
    if (!group) { out.push(job); continue; }
    if (placed.has(job.uploadBatchId!)) continue;
    placed.add(job.uploadBatchId!);
    out.push(...[...group].sort((a, b) => (a.listPosition! - b.listPosition!)));
  }
  return out;
}

/**
 * The jobs a team is given when ticked jobs are assigned: a ticked main job
 * stands for its sub-jobs (the main job is only the heading they sit under);
 * any other ticked job is assigned itself.
 */
export function jobsToAssign<T extends Row>(tickedIds: Iterable<string>, all: T[]): string[] {
  const ticked = new Set(tickedIds);
  const { childrenOf } = groupSubJobs(all);
  const out = new Set<string>();
  for (const job of all) {
    if (!ticked.has(job.id)) continue;
    const children = childrenOf.get(job.id);
    if (children?.length) children.forEach((c) => out.add(c.id));
    else out.add(job.id);
  }
  return [...out];
}

/**
 * The jobs to move when ticked jobs go to another category. Sub-jobs always
 * travel with their main job, so a sub-job ticked on its own is left where it
 * is and reported in `leftBehind`.
 */
export function jobsToMove<T extends Row>(tickedIds: Iterable<string>, all: T[]): { move: string[]; leftBehind: string[] } {
  const ticked = new Set(tickedIds);
  const ids = new Set(all.map((j) => j.id));
  const move: string[] = [];
  const leftBehind: string[] = [];
  for (const job of all) {
    if (!ticked.has(job.id)) continue;
    const isSub = !!job.parentJobId && job.parentJobId !== job.id && ids.has(job.parentJobId);
    if (!isSub) move.push(job.id);
    else if (!ticked.has(job.parentJobId!)) leftBehind.push(job.id);
  }
  return { move, leftBehind };
}
