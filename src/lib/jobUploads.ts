// Every upload of jobs is recorded as one "upload" so it can be undone or
// moved to another category later, and so its jobs stay in the order of the
// list they came from.

import { supabase } from '@/integrations/supabase/client';
import { getActiveContract } from '@/lib/contract';

export interface JobUpload {
  id: string;
  label: string;
  kind: string;
  createdAt: Date;
  createdByEmail: string | null;
  categoryId: string | null;
  jobCount: number;
  mainCount: number;
  /** Jobs that already carry a team, a booking, photos or a completion. */
  touchedCount: number;
  firstJobNumber: string | null;
  firstAddress: string | null;
}

const db = supabase as any;

export async function createUploadBatch(details: { categoryId: string | null; label?: string; kind?: string }): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const { data, error } = await db
    .from('job_upload_batches')
    .insert({
      contract: getActiveContract(),
      category_id: details.categoryId,
      label: (details.label || '').slice(0, 200),
      kind: details.kind || 'upload',
      created_by_email: session?.user?.email ?? null,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

// Jobs created one after another (a works order, several PDFs, pasted rows)
// belong to the same upload while they keep arriving in the same category.
const SAME_UPLOAD_GAP_MS = 3 * 60 * 1000;
let current: { id: string; categoryId: string | null; at: number; next: number } | null = null;
let opening: Promise<void> | null = null;

/** The upload a newly created job belongs to, and its place in it. Never
 *  throws: a job is still created when the upload cannot be recorded. */
export async function autoUploadTag(categoryId: string | null): Promise<{ upload_batch_id: string; list_position: number } | null> {
  try {
    if (!current || current.categoryId !== categoryId || Date.now() - current.at > SAME_UPLOAD_GAP_MS) {
      if (!opening) {
        opening = (async () => {
          const id = await createUploadBatch({ categoryId });
          current = { id, categoryId, at: Date.now(), next: 0 };
        })().finally(() => { opening = null; });
      }
      await opening;
    }
    if (!current || current.categoryId !== categoryId) return null;
    current.at = Date.now();
    return { upload_batch_id: current.id, list_position: current.next++ };
  } catch (error) {
    console.warn('Upload could not be recorded', error);
    return null;
  }
}

/** The next job created starts a new upload (for example a new file drop). */
export const startNewUpload = () => { current = null; };

export async function listUploads(): Promise<JobUpload[]> {
  const { data, error } = await db.rpc('list_job_uploads', { _contract: getActiveContract(), _limit: 40 });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id,
    label: r.label || '',
    kind: r.kind,
    createdAt: new Date(r.created_at),
    createdByEmail: r.created_by_email,
    categoryId: r.category_id,
    jobCount: Number(r.job_count) || 0,
    mainCount: Number(r.main_count) || 0,
    touchedCount: Number(r.touched_count) || 0,
    firstJobNumber: r.first_job_number,
    firstAddress: r.first_address,
  }));
}

/** Remove every job an upload created. Returns how many were removed. */
export async function undoUpload(uploadId: string): Promise<number> {
  const { data, error } = await db.rpc('undo_job_upload', { _batch_id: uploadId });
  if (error) throw error;
  if (current?.id === uploadId) current = null;
  return Number(data) || 0;
}

const chunksOf = <T,>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

/** Where jobs are moved to: another category, another month folder, or both. */
export interface MoveTarget {
  categoryId?: string | null;
  /** Month folder as `yyyy-MM`. */
  month?: string | null;
}

/** Jobs sit in the month folder of their issue date. */
export const issueDateForMonth = (month: string) => `${month}-01T12:00:00.000Z`;

/** Move every job of an upload. Returns how many jobs the upload holds. */
export async function moveUpload(uploadId: string, target: MoveTarget): Promise<void> {
  if (target.categoryId) {
    const { error } = await db.rpc('move_job_upload', { _batch_id: uploadId, _category_id: target.categoryId });
    if (error) throw error;
  }
  if (target.month) {
    const { error } = await db.from('jobs').update({ date_issued: issueDateForMonth(target.month) }).eq('upload_batch_id', uploadId);
    if (error) throw error;
  }
  if (current?.id === uploadId) current = null;
}

/** Move jobs; sub-jobs follow their main job. */
export async function moveJobs(jobIds: string[], target: MoveTarget): Promise<void> {
  for (const chunk of chunksOf(jobIds, 100)) {
    if (target.categoryId) {
      // The database moves the sub-jobs with their main job.
      const { error } = await db.from('jobs').update({ category_id: target.categoryId }).in('id', chunk);
      if (error) throw error;
    }
    if (target.month) {
      const date_issued = issueDateForMonth(target.month);
      const own = await db.from('jobs').update({ date_issued }).in('id', chunk);
      if (own.error) throw own.error;
      const subs = await db.from('jobs').update({ date_issued }).in('parent_job_id', chunk);
      if (subs.error) throw subs.error;
    }
  }
}

/** Set the teams of many jobs in one go, without one phone alert per job. */
export async function updateJobTeams(changes: { id: string; team: string | null; team2: string | null }[]): Promise<void> {
  for (const chunk of chunksOf(changes, 200)) {
    const { error } = await db.rpc('bulk_update_job_teams', { _changes: chunk });
    if (error) throw error;
  }
}
