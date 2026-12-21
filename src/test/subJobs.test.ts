import { describe, it, expect } from 'vitest';
import { groupSubJobs, flattenSubJobs, nextSubJobNumber, summariseSubJobs, filterSubJobs, withMainJobs } from '@/lib/subJobs';

const j = (id: string, jobNumber: string, parentJobId: string | null = null) => ({ id, jobNumber, parentJobId });

describe('sub-jobs', () => {
  it('puts every sub-job under its main job and keeps main jobs in order', () => {
    const jobs = [j('b1', 'B1-S02', 'b'), j('a', 'A'), j('b', 'B'), j('b0', 'B1-S01', 'b'), j('c', 'C')];
    const { topLevel, childrenOf } = groupSubJobs(jobs);
    expect(topLevel.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(childrenOf.get('b')!.map((x) => x.id)).toEqual(['b0', 'b1']);
    expect(childrenOf.has('a')).toBe(false);
  });

  it('a job can hold any number of sub-jobs', () => {
    const jobs = [j('p', 'P'), ...Array.from({ length: 120 }, (_, i) => j(`s${i}`, `P-S${i + 1}`, 'p'))];
    expect(groupSubJobs(jobs).childrenOf.get('p')).toHaveLength(120);
  });

  it('collapsed main jobs hide their sub-jobs, expanded ones show them straight after', () => {
    const { topLevel, childrenOf } = groupSubJobs([j('a', 'A'), j('a1', 'A-S01', 'a'), j('b', 'B'), j('b1', 'B-S01', 'b')]);
    expect(flattenSubJobs(topLevel, childrenOf, () => false).map((x) => x.id)).toEqual(['a', 'b']);
    expect(flattenSubJobs(topLevel, childrenOf, (id) => id === 'b').map((x) => x.id)).toEqual(['a', 'b', 'b1']);
  });

  it('a sub-job whose main job is filtered out is still shown', () => {
    const { topLevel } = groupSubJobs([j('a1', 'A-S01', 'a'), j('b', 'B')]);
    expect(topLevel.map((x) => x.id)).toEqual(['a1', 'b']);
  });

  it('numbers the next sub-job after the highest one in use', () => {
    expect(nextSubJobNumber('D100', [])).toBe('D100-S01');
    expect(nextSubJobNumber('D100', ['D100-S01', 'D100-S03', 'D1000-S09', 'd100-s02'])).toBe('D100-S04');
  });
  it('counts each sub-job once as done, booked or still to book', () => {
    const doors = [
      { status: 'complete', bookedDate: new Date() },
      { isCompleted: true },
      { status: 'started', bookedDate: new Date() },
      { status: 'pending' },
      {},
    ];
    expect(summariseSubJobs(doors)).toEqual({ total: 5, done: 2, booked: 1, toBook: 2, percentDone: 40 });
    expect(summariseSubJobs([])).toEqual({ total: 0, done: 0, booked: 0, toBook: 0, percentDone: 0 });
  });

  it('narrows a long list of sub-jobs by group and by typed text', () => {
    const doors = [
      { jobNumber: 'D1-S01', name: 'Front door', status: 'complete' },
      { jobNumber: 'D1-S02', name: 'Kitchen door', bookedDate: new Date(), team: 'Bartek' },
      { jobNumber: 'D1-S03', name: 'Bedroom 1 door', description: 'FD30 with closer' },
    ];
    expect(filterSubJobs(doors, 'all').length).toBe(3);
    expect(filterSubJobs(doors, 'done').map((d) => d.jobNumber)).toEqual(['D1-S01']);
    expect(filterSubJobs(doors, 'booked').map((d) => d.jobNumber)).toEqual(['D1-S02']);
    expect(filterSubJobs(doors, 'toBook').map((d) => d.jobNumber)).toEqual(['D1-S03']);
    expect(filterSubJobs(doors, 'all', 'fd30').map((d) => d.jobNumber)).toEqual(['D1-S03']);
    expect(filterSubJobs(doors, 'all', 'bartek').map((d) => d.jobNumber)).toEqual(['D1-S02']);
    expect(filterSubJobs(doors, 'done', 'kitchen')).toEqual([]);
  });
  it('keeps every sub-job under its main job in the main list, booked and finished ones included', () => {
    const all = [j('p', 'P'), j('s1', 'P-S01', 'p'), j('s2', 'P-S02', 'p'), j('s3', 'P-S03', 'p'), j('q', 'Q')];
    // the main list lets through the main job and only its unbooked door
    const shown = withMainJobs([all[0], all[3], all[4]], all, true);
    expect(shown.map((x) => x.id).sort()).toEqual(['p', 'q', 's1', 's2', 's3']);
    expect(groupSubJobs(shown).topLevel.map((x) => x.id)).toEqual(['p', 'q']);
  });

  it('a sub-job found by a tab or a search is listed under its main job, without the other sub-jobs', () => {
    const all = [j('p', 'P'), j('s1', 'P-S01', 'p'), j('s2', 'P-S02', 'p'), j('q', 'Q')];
    const shown = withMainJobs([all[2]], all, false);
    expect(shown.map((x) => x.id)).toEqual(['p', 's2']);
    const { topLevel, childrenOf } = groupSubJobs(shown);
    expect(topLevel.map((x) => x.id)).toEqual(['p']);
    expect(childrenOf.get('p')!.map((x) => x.id)).toEqual(['s2']);
  });
});
