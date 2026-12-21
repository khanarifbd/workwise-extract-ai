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
