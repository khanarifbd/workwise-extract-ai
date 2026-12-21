import { describe, it, expect } from 'vitest';
import {
  parseSubJobRows, normaliseImportedJobs, parseCsv, chunkText, subJobsNotYetAdded,
  EXAMPLE_HEADINGS, EXAMPLE_ROWS,
} from '@/lib/subJobImport';

describe('bulk upload of main jobs with sub-jobs', () => {
  it('reads the example sheet as 3 main jobs holding 3, 2 and 4 doors', () => {
    const { recognised, jobs } = parseSubJobRows([EXAMPLE_HEADINGS, ...EXAMPLE_ROWS]);
    expect(recognised).toBe(true);
    expect(jobs.map((j) => j.jobNumber)).toEqual(['BAS-D-1001', 'BAS-D-1002', 'BAS-D-1003']);
    expect(jobs.map((j) => j.subJobs.length)).toEqual([3, 2, 4]);
    expect(jobs[0]).toMatchObject({
      address: '14 Example Close, Basildon, SS14 0AA',
      name: 'Mrs Sample',
      phoneNumber: '07000 000001',
      description: 'Fire door replacement programme - 3 doors',
    });
    expect(jobs[0].subJobs[1]).toEqual({
      name: 'Kitchen door',
      description: 'Replace with FD30 internal door, fit intumescent strips and cold smoke seals',
    });
  });

  it('groups rows that repeat the job number, even when they are apart', () => {
    const { jobs } = parseSubJobRows([
      ['Title row'],
      ['Job No', 'Property', 'Door', 'Description'],
      ['A1', '1 High St', 'Front', 'Replace'],
      ['B2', '2 Low St', 'Back', 'Repair'],
      ['a1', '1 High St', 'Kitchen', 'Ease'],
    ]);
    expect(jobs).toHaveLength(2);
    expect(jobs[0].subJobs.map((s) => s.name)).toEqual(['Front', 'Kitchen']);
    expect(jobs[0].subJobs[0].description).toBe('Replace');
  });

  it('groups by address when the sheet has no job numbers and numbers unnamed doors', () => {
    const { jobs } = parseSubJobRows([
      ['Address', 'Door', 'Works'],
      ['1 High St', '1', 'Replace'],
      ['1 High St', '', 'Repair'],
    ]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].subJobs.map((s) => s.name)).toEqual(['Door 1', 'Door 2']);
  });

  it('does not guess when the headings are not recognisable', () => {
    expect(parseSubJobRows([['Foo', 'Bar'], ['1', '2']]).recognised).toBe(false);
  });

  it('joins main jobs the AI reader returned twice and drops empty ones', () => {
    const jobs = normaliseImportedJobs([
      { jobNumber: 'A1', address: '1 High St', subJobs: [{ name: 'Front', description: 'x' }] },
      { jobNumber: '', address: '', subJobs: [] },
      { jobNumber: 'A1', address: '', description: 'Overall', subJobs: [{ name: 'Back', description: 'y' }] },
    ]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].description).toBe('Overall');
    expect(jobs[0].subJobs.map((s) => s.name)).toEqual(['Front', 'Back']);
  });

  it('skips doors already under the main job when the same list is uploaded again', () => {
    const incoming = [{ name: 'Front door', description: '' }, { name: 'Kitchen door', description: '' }];
    expect(subJobsNotYetAdded(incoming, ['front  DOOR']).map((s) => s.name)).toEqual(['Kitchen door']);
  });

  it('reads quoted CSV cells and splits long text on lines', () => {
    expect(parseCsv('a,"b, c"\r\n"d ""e""",f\n')).toEqual([['a', 'b, c'], ['d "e"', 'f']]);
    const chunks = chunkText(['aaaa', 'bbbb', 'cccc'].join('\n'), 9);
    expect(chunks).toEqual(['aaaa\nbbbb', 'cccc']);
  });
});
