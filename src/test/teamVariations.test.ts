import { describe, it, expect } from 'vitest';
import { MAX_VARIATIONS_PER_JOB, mainNumberOf, nextVariationNumber, variationRow } from '../../supabase/functions/create-team-variation/variation';
import { groupForPhone, mainJobNumberOf, shortSubJobNumber, variationsOf } from '@/lib/subJobs';

const job = (over: Record<string, unknown> = {}) => ({
  id: 'main', job_number: 'BAS-1001', name: 'Example House', address: '1 Example Road', phone_number: '01268 000000',
  category_id: 'cat', team: 'Indika', team2: null, booked_date: '2026-12-23T09:00:00Z', parent_job_id: null, ...over,
});

describe('variations added from the phone', () => {
  it('numbers a variation after its main job: -V01, then -V02', () => {
    expect(nextVariationNumber('BAS-1001', [])).toBe('BAS-1001-V01');
    expect(nextVariationNumber('BAS-1001', ['BAS-1001-V01', 'BAS-1001-S07'])).toBe('BAS-1001-V02');
  });

  it('never reuses a variation number, even when an earlier one was removed', () => {
    expect(nextVariationNumber('BAS-1001', ['BAS-1001-V03'])).toBe('BAS-1001-V04');
    expect(nextVariationNumber('BAS-1001', ['bas-1001-v09'])).toBe('BAS-1001-V10');
  });

  it('ignores other jobs whose number only starts the same way', () => {
    expect(nextVariationNumber('BAS-100', ['BAS-1001-V05', 'BAS-100-VOID'])).toBe('BAS-100-V01');
  });

  it('files a variation raised on a door under the main job of that door', () => {
    const main = job();
    const door = job({ id: 'door', job_number: 'BAS-1001-S03', parent_job_id: 'main', team: 'Indika', team2: 'Sam' });
    const row = variationRow({ source: door, main, jobNumber: 'BAS-1001-V01', title: ' Replace frame ', details: ' rotten ', teamName: 'Indika', now: '2026-12-23T10:00:00Z' });
    expect(row).toMatchObject({
      job_number: 'BAS-1001-V01', parent_job_id: 'main', is_variation: true, name: 'Replace frame', description: 'rotten',
      category_id: 'cat', team: 'Indika', team2: 'Sam', booked_date: '2026-12-23T09:00:00Z', status: 'pending', address: '1 Example Road',
    });
    expect(row.attachments).toEqual([]);
  });

  it('reads the main job number from a variation number', () => {
    expect(mainNumberOf('BAS-1001-V02')).toBe('BAS-1001');
    expect(mainNumberOf('BAS-1001-S07')).toBe('BAS-1001');
    expect(mainJobNumberOf('BAS-1001-V02')).toBe('BAS-1001');
    expect(shortSubJobNumber('BAS-1001-V02')).toBe('V02');
  });

  it('caps the variations one job can hold', () => {
    expect(MAX_VARIATIONS_PER_JOB).toBe(50);
  });

  it('lists a job\'s variations in number order, leaving out the job itself and other jobs', () => {
    const all = [
      { id: 'main', jobNumber: 'BAS-1001', parentJobId: null },
      { id: 'v2', jobNumber: 'BAS-1001-V02', parentJobId: 'main', isVariation: true },
      { id: 'v1', jobNumber: 'BAS-1001-V01', parentJobId: 'main', isVariation: true },
      { id: 'door', jobNumber: 'BAS-1001-S01', parentJobId: 'main' },
      { id: 'other', jobNumber: 'BAS-2000-V01', parentJobId: 'elsewhere', isVariation: true },
    ];
    expect(variationsOf(all[0], all).map((j) => j.id)).toEqual(['v1', 'v2']);
    // from a door or from another variation, the same address's variations show
    expect(variationsOf(all[3], all).map((j) => j.id)).toEqual(['v1', 'v2']);
    expect(variationsOf(all[2], all).map((j) => j.id)).toEqual(['v2']);
  });

  it('folds a variation into the address card with the doors on the phone', () => {
    const items = groupForPhone([
      { id: 'd1', jobNumber: 'BAS-1001-S01', parentJobId: 'main' },
      { id: 'v1', jobNumber: 'BAS-1001-V01', parentJobId: 'main' },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'group', parentNumber: 'BAS-1001' });
  });
});
