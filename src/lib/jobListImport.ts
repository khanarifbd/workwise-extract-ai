// Creating the jobs of an uploaded job list (main jobs with sub-jobs).
// Everything is saved in groups rather than one job at a time, each group is
// tried again when the connection drops, and a job that fails is reported by
// name instead of stopping the upload.

import { supabase } from '@/integrations/supabase/client';
import { getActiveContract } from '@/lib/contract';
import { mapJobToDatabase } from '@/lib/api';
import { createUploadBatch } from '@/lib/jobUploads';
import { officeOnlyNotes } from '@/lib/officeNotes';
import { nextSubJobNumber } from '@/lib/subJobs';
import { addressKey, buildBlankJob, subJobsNotYetAdded, type ImportedMainJob } from '@/lib/subJobImport';

export interface JobListImportResult {
  mainsCreated: number;
  mainsReused: number;
  subsCreated: number;
  subsSkipped: number;
  problems: string[];
  /** The upload these jobs were recorded under (to undo or move it). */
  uploadId: string | null;
}

const db = supabase as any;
const GROUP = 100;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lower = (v: string) => (v || '').trim().toLowerCase();

type Row = Record<string, any> & { id: string; job_number: string };
type Outcome = 'saved' | 'numberTaken' | 'failed';

const isDuplicate = (error: any) => error?.code === '23505';

/** Did a save that looked failed (a dropped connection) reach the database? */
const alreadySaved = async (id: string): Promise<boolean> => {
  const { data } = await db.from('jobs').select('id').eq('id', id).maybeSingle();
  return !!data;
};

const saveOne = async (row: Row): Promise<Outcome> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await db.from('jobs').insert(row);
    if (!error) return 'saved';
    if (await alreadySaved(row.id).catch(() => false)) return 'saved';
    if (isDuplicate(error)) return 'numberTaken';
    await sleep(600 * (attempt + 1));
  }
  return 'failed';
};

/** Save rows a group at a time. A group that fails is tried again, then
 *  saved row by row so one bad row cannot take the others with it. */
async function saveRows(rows: Row[], onSaved: (count: number) => void): Promise<Map<string, Outcome>> {
  const outcome = new Map<string, Outcome>();
  for (let start = 0; start < rows.length; start += GROUP) {
    const group = rows.slice(start, start + GROUP);
    let saved = false;
    for (let attempt = 0; attempt < 3 && !saved; attempt++) {
      const { error } = await db.from('jobs').insert(group);
      if (!error) { saved = true; break; }
      if (isDuplicate(error)) break;
      await sleep(700 * (attempt + 1));
    }
    if (saved) group.forEach((r) => outcome.set(r.id, 'saved'));
    else for (const row of group) outcome.set(row.id, await saveOne(row));
    onSaved(group.length);
  }
  return outcome;
}

interface ExistingJob { id: string; jobNumber: string; name: string; address: string; phoneNumber: string; dateIssued: string | null; parentJobId: string | null }

/** Every job already in the category, read fresh from the database. */
async function fetchCategoryJobs(categoryId: string): Promise<ExistingJob[]> {
  const out: ExistingJob[] = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await db
      .from('jobs')
      .select('id,job_number,name,address,phone_number,date_issued,parent_job_id')
      .eq('category_id', categoryId)
      .is('deleted_at', null)
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    for (const r of data || []) {
      out.push({ id: r.id, jobNumber: r.job_number, name: r.name, address: r.address || '', phoneNumber: r.phone_number || '', dateIssued: r.date_issued, parentJobId: r.parent_job_id });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Job numbers from the list that some other job already uses. */
async function numbersInUse(numbers: string[]): Promise<Set<string>> {
  const used = new Set<string>();
  for (let i = 0; i < numbers.length; i += GROUP) {
    const { data, error } = await db.from('jobs').select('job_number').in('job_number', numbers.slice(i, i + GROUP)).is('deleted_at', null);
    if (error) throw error;
    for (const r of data || []) used.add(lower(r.job_number));
  }
  return used;
}

export async function importJobList(options: {
  imported: ImportedMainJob[];
  categoryId: string;
  /** Shown in the list of uploads, usually the file name. */
  fileLabel?: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<JobListImportResult> {
  const { imported, categoryId } = options;
  const result: JobListImportResult = { mainsCreated: 0, mainsReused: 0, subsCreated: 0, subsSkipped: 0, problems: [], uploadId: null };
  const total = imported.reduce((n, m) => n + 1 + m.subJobs.length, 0);
  let done = 0;
  const tick = (n = 1) => { done += n; options.onProgress?.(Math.min(done, total), total); };
  const titleOf = (main: ImportedMainJob, index: number) => main.jobNumber || main.address || `Main job ${index + 1}`;

  // What is already there, so the same list uploaded twice adds nothing twice.
  const existing = await fetchCategoryJobs(categoryId);
  const mainsByNumber = new Map<string, ExistingJob>();
  const mainsByAddress = new Map<string, ExistingJob>();
  const subsOf = new Map<string, ExistingJob[]>();
  for (const job of existing) {
    if (job.parentJobId) {
      const list = subsOf.get(job.parentJobId);
      if (list) list.push(job); else subsOf.set(job.parentJobId, [job]);
      continue;
    }
    mainsByNumber.set(lower(job.jobNumber), job);
    const k = addressKey(job.address);
    if (k && !mainsByAddress.has(k)) mainsByAddress.set(k, job);
  }
  const listedNumbers = imported.map((m) => m.jobNumber.trim()).filter(Boolean);
  const usedElsewhere = listedNumbers.length ? await numbersInUse(listedNumbers) : new Set<string>();

  const contract = getActiveContract();
  const issued = new Date();
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  let uploadId: string | null = null;
  const upload = async () => (uploadId ??= await createUploadBatch({ categoryId, label: options.fileLabel, kind: 'job-list' }));
  const toRow = (details: Parameters<typeof buildBlankJob>[0], extra: Record<string, unknown>): Row => ({
    ...mapJobToDatabase(buildBlankJob(details)),
    id: crypto.randomUUID(),
    category_id: categoryId,
    contract,
    ...extra,
  });

  // 1. Main jobs.
  type Parent = { id: string; jobNumber: string; address: string; phoneNumber: string; dateIssued: string | Date | null; index: number; isNew: boolean };
  const parents: (Parent | null)[] = [];
  const mainRows: Row[] = [];
  for (let index = 0; index < imported.length; index++) {
    const main = imported[index];
    const found = main.jobNumber.trim()
      ? mainsByNumber.get(lower(main.jobNumber))
      : mainsByAddress.get(addressKey(main.address));
    if (found) {
      parents.push({ id: found.id, jobNumber: found.jobNumber, address: found.address, phoneNumber: found.phoneNumber, dateIssued: found.dateIssued, index, isNew: false });
      result.mainsReused++;
      tick();
      continue;
    }
    if (main.jobNumber.trim() && usedElsewhere.has(lower(main.jobNumber))) {
      result.problems.push(`${titleOf(main, index)}: this job number is already used by another job, so it was left out.`);
      parents.push(null);
      tick(1 + main.subJobs.length);
      continue;
    }
    const row = toRow({
      jobNumber: main.jobNumber.trim() || `JOB-${stamp}-${String(index + 1).padStart(3, '0')}`,
      name: main.name || 'Unknown',
      address: main.address,
      phoneNumber: main.phoneNumber,
      description: main.description,
      dateIssued: issued,
    }, { upload_batch_id: await upload(), list_position: index });
    mainRows.push(row);
    parents.push({ id: row.id, jobNumber: row.job_number, address: main.address, phoneNumber: main.phoneNumber, dateIssued: issued, index, isNew: true });
  }
  const mainOutcome = await saveRows(mainRows, tick);
  for (let index = 0; index < parents.length; index++) {
    const parent = parents[index];
    if (!parent?.isNew) continue;
    const outcome = mainOutcome.get(parent.id);
    if (outcome === 'saved') { result.mainsCreated++; continue; }
    const main = imported[index];
    result.problems.push(outcome === 'numberTaken'
      ? `${titleOf(main, index)}: this job number is already used by another job, so it was left out.`
      : `${titleOf(main, index)}: the main job could not be created.`);
    parents[index] = null;
    tick(main.subJobs.length);
  }

  // 2. Sub-jobs, in the order of the list.
  const subRows: Row[] = [];
  const describe = new Map<string, { title: string; name: string; parent: Parent; taken: string[] }>();
  let position = 0;
  for (let index = 0; index < imported.length; index++) {
    const parent = parents[index];
    if (!parent) continue;
    const main = imported[index];
    const already = subsOf.get(parent.id) ?? [];
    const toAdd = subJobsNotYetAdded(main.subJobs, already.map((s) => s.name));
    const skipped = main.subJobs.length - toAdd.length;
    if (skipped) { result.subsSkipped += skipped; tick(skipped); }
    const taken = already.map((s) => s.jobNumber);
    for (const sub of toAdd) {
      const jobNumber = nextSubJobNumber(parent.jobNumber, taken);
      taken.push(jobNumber);
      const row = toRow({
        jobNumber,
        name: sub.name,
        address: parent.address,
        phoneNumber: parent.phoneNumber,
        description: sub.description,
        // Costs and flags from the list: for the office, not the phones.
        privateNotes: officeOnlyNotes(sub.notes),
        dateIssued: (parent.dateIssued ? new Date(parent.dateIssued) : issued),
        parentJobId: parent.id,
      }, { upload_batch_id: await upload(), list_position: position++ });
      subRows.push(row);
      describe.set(row.id, { title: titleOf(main, index), name: sub.name, parent, taken });
    }
  }
  const subOutcome = await saveRows(subRows, tick);
  for (const row of subRows) {
    let outcome = subOutcome.get(row.id);
    const info = describe.get(row.id)!;
    // Someone else took the number a moment ago: move on to the next one.
    for (let attempt = 0; outcome === 'numberTaken' && attempt < 5; attempt++) {
      row.job_number = nextSubJobNumber(info.parent.jobNumber, info.taken);
      info.taken.push(row.job_number);
      outcome = await saveOne(row);
    }
    if (outcome === 'saved') result.subsCreated++;
    else result.problems.push(`${info.title}: "${info.name}" could not be created.`);
  }

  result.uploadId = uploadId;
  options.onProgress?.(total, total);
  return result;
}
