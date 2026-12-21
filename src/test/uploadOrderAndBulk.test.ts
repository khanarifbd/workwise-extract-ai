import { describe, expect, it } from 'vitest';
import { inUploadOrder, jobsToAssign, jobsToMove } from '@/lib/subJobs';

const job = (id: string, extra: Record<string, unknown> = {}) => ({ id, jobNumber: id, parentJobId: null as string | null, ...extra });

describe('inUploadOrder', () => {
  it('lists the jobs of an upload in the order of the uploaded list', () => {
    const jobs = [
      job('c', { uploadBatchId: 'u1', listPosition: 2 }),
      job('a', { uploadBatchId: 'u1', listPosition: 0 }),
      job('b', { uploadBatchId: 'u1', listPosition: 1 }),
    ];
    expect(inUploadOrder(jobs).map((j) => j.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps other jobs where they are and newer uploads above older ones', () => {
    const jobs = [
      job('new2', { uploadBatchId: 'new', listPosition: 1 }),
      job('old-single'),
      job('new1', { uploadBatchId: 'new', listPosition: 0 }),
      job('older2', { uploadBatchId: 'older', listPosition: 1 }),
      job('older1', { uploadBatchId: 'older', listPosition: 0 }),
    ];
    expect(inUploadOrder(jobs).map((j) => j.id)).toEqual(['new1', 'new2', 'old-single', 'older1', 'older2']);
  });
});

describe('jobsToAssign', () => {
  const all = [job('main'), job('d1', { parentJobId: 'main' }), job('d2', { parentJobId: 'main' }), job('single')];

  it('gives a ticked main job\'s sub-jobs to the team, not the main job itself', () => {
    expect(jobsToAssign(['main'], all).sort()).toEqual(['d1', 'd2']);
  });

  it('assigns a ticked ordinary job and a ticked sub-job themselves', () => {
    expect(jobsToAssign(['single', 'd2'], all).sort()).toEqual(['d2', 'single']);
  });

  it('never lists a job twice when a main job and its sub-job are both ticked', () => {
    expect(jobsToAssign(['main', 'd1'], all).sort()).toEqual(['d1', 'd2']);
  });
});

describe('jobsToMove', () => {
  const all = [job('main'), job('d1', { parentJobId: 'main' }), job('other'), job('o1', { parentJobId: 'other' })];

  it('moves main jobs (their sub-jobs follow) and leaves a lone ticked sub-job', () => {
    expect(jobsToMove(['main', 'd1', 'o1'], all)).toEqual({ move: ['main'], leftBehind: ['o1'] });
  });
});
