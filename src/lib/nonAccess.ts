import type { Job } from '@/types/job';

export const MAX_PHOTO_BATCH = 100;
export const MIN_NON_ACCESS_REASON_LENGTH = 3;
export const MAX_NON_ACCESS_REASON_LENGTH = 2000;

/** Clamp a photo selection to MAX_PHOTO_BATCH and report how many were dropped. */
export function clampPhotoBatch<T>(files: readonly T[], max: number = MAX_PHOTO_BATCH): { accepted: T[]; skipped: number } {
  if (files.length <= max) return { accepted: [...files], skipped: 0 };
  return { accepted: files.slice(0, max), skipped: files.length - max };
}

/** True when a job has been flagged as Non-Access by a team or the office. */
export function isNonAccessJob(job: Pick<Job, 'status' | 'blockerType'>): boolean {
  return job.status === 'non_access' || job.blockerType === 'no_access';
}

/** Returns the supporting description for a Non-Access job, if any. */
export function nonAccessReasonOf(job: Pick<Job, 'blockerNotes' | 'progressNotes'>): string {
  const direct = (job.blockerNotes || '').trim();
  if (direct) return direct;
  const match = (job.progressNotes || '').match(/--- NON ACCESS ---[\s\S]*?Reason:\s*(.+)/i);
  return match?.[1]?.trim() || '';
}

/** Validate the supporting description an operative enters when logging Non-Access. */
export function validateNonAccessReason(raw: string): { ok: true; reason: string } | { ok: false; error: string } {
  const reason = raw.trim();
  if (reason.length < MIN_NON_ACCESS_REASON_LENGTH) {
    return { ok: false, error: 'Please enter a short description of why access could not be gained.' };
  }
  if (reason.length > MAX_NON_ACCESS_REASON_LENGTH) {
    return { ok: false, error: `Description must be under ${MAX_NON_ACCESS_REASON_LENGTH} characters.` };
  }
  return { ok: true, reason };
}

/** Format a timestamped Non-Access entry appended to progress notes. */
export function formatNonAccessNote(existingNotes: string, teamName: string, reason: string, isoTimestamp: string): string {
  const when = new Date(isoTimestamp).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
  const entry = `--- NON ACCESS ---\nLogged by: ${teamName}\nDate: ${when}\nReason: ${reason.trim()}`;
  const trimmed = existingNotes.trim();
  return trimmed ? `${trimmed}\n\n${entry}` : entry;
}