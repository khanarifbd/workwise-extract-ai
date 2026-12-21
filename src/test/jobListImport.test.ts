import { beforeEach, describe, expect, it, vi } from 'vitest';

// A small stand-in for the database: a jobs table that can be told to drop a
// save, the way a poor connection does.
const state = vi.hoisted(() => ({
  jobs: [] as any[],
  batches: [] as any[],
  failNextInserts: 0,
  failFor: null as null | ((row: any) => boolean),
  insertCalls: 0,
}));

vi.mock('@/integrations/supabase/client', () => {
  const query = (table: string) => {
    const filters: ((r: any) => boolean)[] = [];
    let range: [number, number] | null = null;
    let single = false;
    let op: 'select' | 'insert' = 'select';
    let payload: any = null;
    const run = () => {
      if (op === 'insert') {
        if (table === 'job_upload_batches') {
          const row = { id: `batch-${state.batches.length + 1}`, ...payload };
          state.batches.push(row);
          return { data: row, error: null };
        }
        state.insertCalls++;
        const rows = Array.isArray(payload) ? payload : [payload];
        if (state.failNextInserts > 0) { state.failNextInserts--; return { data: null, error: { message: 'Failed to fetch' } }; }
        if (state.failFor && rows.some(state.failFor)) return { data: null, error: { message: 'Failed to fetch' } };
        const taken = new Set(state.jobs.map((j) => j.job_number.toLowerCase()));
        if (rows.some((r) => taken.has(r.job_number.toLowerCase()))) return { data: null, error: { code: '23505', message: 'duplicate' } };
        state.jobs.push(...rows.map((r) => ({ deleted_at: null, parent_job_id: null, ...r })));
        return { data: null, error: null };
      }
      let rows = (table === 'jobs' ? state.jobs : state.batches).filter((r) => filters.every((f) => f(r)));
      rows = [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      if (range) rows = rows.slice(range[0], range[1] + 1);
      return { data: single ? rows[0] ?? null : rows, error: null };
    };
    const q: any = {
      select: () => q,
      insert: (rows: any) => { op = 'insert'; payload = rows; return q; },
      eq: (col: string, v: any) => { filters.push((r) => r[col] === v); return q; },
      is: (col: string, v: any) => { filters.push((r) => (r[col] ?? null) === v); return q; },
      in: (col: string, list: any[]) => { filters.push((r) => list.includes(r[col])); return q; },
      order: () => q,
      range: (a: number, b: number) => { range = [a, b]; return q; },
      maybeSingle: () => { single = true; return q; },
      single: () => { single = true; return q; },
      then: (resolve: any, reject: any) => Promise.resolve(run()).then(resolve, reject),
    };
    return q;
  };
  return { supabase: { from: query, auth: { getSession: async () => ({ data: { session: { user: { email: 'office@example.com' } } } }) } } };
});

import { importJobList } from '@/lib/jobListImport';
import type { ImportedMainJob } from '@/lib/subJobImport';

const list = (mains: number, subsEach: number): ImportedMainJob[] =>
  Array.from({ length: mains }, (_, m) => ({
    jobNumber: '', name: '', phoneNumber: '', description: '',
    address: `${m + 1} Example Road`,
    subJobs: Array.from({ length: subsEach }, (_, s) => ({ name: `Job ${m * 100 + s}`, description: `Work ${s}`, notes: 'Fee: 10' })),
  }));

const mainsOf = () => state.jobs.filter((j) => !j.parent_job_id);
const subsOf = () => state.jobs.filter((j) => j.parent_job_id);

describe('importJobList', () => {
  beforeEach(() => {
    state.jobs = []; state.batches = []; state.failNextInserts = 0; state.failFor = null; state.insertCalls = 0;
  });

  it('creates every main job and sub-job of a long list, in groups', async () => {
    const result = await importJobList({ imported: list(306, 2), categoryId: 'cat', fileLabel: 'list.pdf' });
    expect(result.problems).toEqual([]);
    expect(result).toMatchObject({ mainsCreated: 306, subsCreated: 612, mainsReused: 0, subsSkipped: 0 });
    expect(mainsOf()).toHaveLength(306);
    expect(subsOf()).toHaveLength(612);
    // 918 jobs in groups of 100, not 918 separate saves.
    expect(state.insertCalls).toBeLessThanOrEqual(12);
  });

  it('records one upload and keeps the order of the list', async () => {
    const result = await importJobList({ imported: list(5, 2), categoryId: 'cat', fileLabel: 'list.xlsx' });
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0]).toMatchObject({ label: 'list.xlsx', category_id: 'cat' });
    expect(result.uploadId).toBe(state.batches[0].id);
    expect(state.jobs.every((j) => j.upload_batch_id === result.uploadId)).toBe(true);
    const mains = mainsOf().sort((a, b) => a.list_position - b.list_position);
    expect(mains.map((j) => j.address)).toEqual(['1 Example Road', '2 Example Road', '3 Example Road', '4 Example Road', '5 Example Road']);
    const subs = subsOf().sort((a, b) => a.list_position - b.list_position);
    expect(subs.slice(0, 3).map((j) => j.name)).toEqual(['Job 0', 'Job 1', 'Job 100']);
  });

  it('tries a dropped save again, so nothing is left out', async () => {
    state.failNextInserts = 2; // the connection drops twice
    const result = await importJobList({ imported: list(30, 2), categoryId: 'cat' });
    expect(result.problems).toEqual([]);
    expect(result).toMatchObject({ mainsCreated: 30, subsCreated: 60 });
  }, 20000);

  it('names the jobs that could not be saved and still saves the rest', async () => {
    state.failFor = (row) => row.address === '2 Example Road' && !row.parent_job_id;
    const result = await importJobList({ imported: list(4, 2), categoryId: 'cat' });
    expect(result).toMatchObject({ mainsCreated: 3, subsCreated: 6 });
    expect(result.problems).toEqual(['2 Example Road: the main job could not be created.']);
    expect(subsOf().every((j) => mainsOf().some((m) => m.id === j.parent_job_id))).toBe(true);
  }, 30000);

  it('adds nothing twice when the same list is uploaded again', async () => {
    await importJobList({ imported: list(6, 3), categoryId: 'cat' });
    const again = await importJobList({ imported: list(6, 3), categoryId: 'cat' });
    expect(again).toMatchObject({ mainsCreated: 0, mainsReused: 6, subsCreated: 0, subsSkipped: 18 });
    expect(state.jobs).toHaveLength(24);
  });

  it('adds only the new sub-jobs to a main job that is already there', async () => {
    await importJobList({ imported: list(1, 2), categoryId: 'cat' });
    const more = list(1, 3);
    const result = await importJobList({ imported: more, categoryId: 'cat' });
    expect(result).toMatchObject({ mainsReused: 1, subsCreated: 1, subsSkipped: 2 });
    const numbers = subsOf().map((j) => j.job_number.slice(-4)).sort();
    expect(numbers).toEqual(['-S01', '-S02', '-S03']);
  });
});
