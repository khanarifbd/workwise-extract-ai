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
