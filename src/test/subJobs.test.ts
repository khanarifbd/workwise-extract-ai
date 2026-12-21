import { describe, it, expect } from 'vitest';
import { groupSubJobs, flattenSubJobs, nextSubJobNumber } from '@/lib/subJobs';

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
});
