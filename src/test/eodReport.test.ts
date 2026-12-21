import { describe, it, expect } from 'vitest';
import { catalogueEod, emptyEodDraft, eodCounts, eodDayLabel, eodMatches, eodPayload, eodProblems, type EodReport } from '@/lib/eodReport';

const job = (over = {}) => ({ key: 'k', label: 'Door 3', jobNumber: 'B100-3', note: 'Hung and sealed', status: null, ...over });
const report = (over: Partial<EodReport>): EodReport => ({
  id: Math.random().toString(), team_id: 't', team_name: 'Indika', report_date: '2026-12-21', operative_name: 'Indika',
  job_notes: [], general_notes: '', productivity_ideas: '', signed_off_by: 'Indika', submitted_at: '2026-12-21T17:00:00Z',
  read_at: null, read_by: null, ...over,
});

describe('End of Day report rules', () => {
  it('keeps each guided field separately when sending and accepts a next-step note', () => {
    const draft = { ...emptyEodDraft('Sam'), signedOffBy: 'Sam', jobNotes: [job({ note: '', description: ' Fire door ', nextStep: ' Order seals ', outstandingWorks: ' Fit seals ' })] };
    expect(eodProblems(draft)).toEqual([]);
    expect(eodPayload(draft).jobNotes[0]).toMatchObject({ description: 'Fire door', note: '', nextStep: 'Order seals', outstandingWorks: 'Fit seals' });
    expect(eodProblems({ ...draft, jobNotes: [job({ label: '', jobNumber: '', note: '', nextStep: 'Order seals' })] })).toContain('Say which job one of your notes is about.');
  });

  it('keeps old job notes compatible without new fields', () => {
    expect(eodPayload({ ...emptyEodDraft('Sam'), signedOffBy: 'Sam', jobNotes: [job()] }).jobNotes[0]).toMatchObject({ note: 'Hung and sealed', description: '', nextStep: '', outstandingWorks: '' });
  });
  it('needs a name, something written and a sign-off before it can be sent', () => {
    expect(eodProblems(emptyEodDraft())).toEqual([
      'Add your name.', 'Add at least one job or a note about the day.', 'Sign off the report.',
    ]);
  });

  it('can be sent with one job note, a name and a sign-off', () => {
    expect(eodProblems({ ...emptyEodDraft('Indika'), jobNotes: [job()], signedOffBy: 'Indika' })).toEqual([]);
  });

  it('can be sent with only a note about the day', () => {
    expect(eodProblems({ ...emptyEodDraft('Indika'), generalNotes: 'Van off the road', signedOffBy: 'Indika' })).toEqual([]);
  });

  it('accepts a job marked finished with no note, but not a job with nothing said', () => {
    const base = { ...emptyEodDraft('Indika'), signedOffBy: 'Indika' };
    expect(eodProblems({ ...base, jobNotes: [job({ note: '', status: 'finished' })] })).toEqual([]);
    expect(eodProblems({ ...base, jobNotes: [job({ note: '' })] })).toEqual(['Add a note for #B100-3 · Door 3, or remove it.']);
  });

  it('leaves untouched job lines out of what is sent', () => {
    const sent = eodPayload({ ...emptyEodDraft(' Indika '), jobNotes: [job(), { key: 'x', label: '', note: '  ' }], signedOffBy: 'Indika' });
    expect(sent.operativeName).toBe('Indika');
    expect(sent.jobNotes).toHaveLength(1);
    expect(sent.jobNotes[0]).not.toHaveProperty('key');
  });
});

describe('End of Day reports in the office', () => {
  it('catalogues reports by month then day, newest first, and counts the unread', () => {
    const months = catalogueEod([
      report({ id: 'a', report_date: '2026-11-30' }),
      report({ id: 'b', report_date: '2026-12-21', submitted_at: '2026-12-21T16:00:00Z', read_at: '2026-12-21T18:00:00Z' }),
      report({ id: 'c', report_date: '2026-12-21', submitted_at: '2026-12-21T17:30:00Z' }),
      report({ id: 'd', report_date: '2026-12-18' }),
    ]);
    expect(months.map((m) => m.month)).toEqual(['December 2026', 'November 2026']);
    expect(months[0].days.map((d) => d.date)).toEqual(['2026-12-21', '2026-12-18']);
    expect(months[0].days[0].reports.map((r) => r.id)).toEqual(['c', 'b']);
    expect(months[0].days[0].unread).toBe(1);
  });

  it('names the day in full', () => {
    expect(eodDayLabel('2026-12-21')).toBe('Monday 21 December 2026');
  });

  it('counts finished and unfinished jobs', () => {
    const r = report({ job_notes: [job({ status: 'finished' }), job({ status: 'not_finished' }), job()] });
    expect(eodCounts(r)).toEqual({ jobs: 3, finished: 1, notFinished: 1 });
  });

  it('finds a report by operative, job number or words in a note', () => {
    const r = report({ operative_name: 'Sam', job_notes: [job({ note: 'Waiting on hinges' })] });
    expect(eodMatches(r, 'sam hinges')).toBe(true);
    expect(eodMatches(r, 'b100')).toBe(true);
    expect(eodMatches(r, 'roof')).toBe(false);
    expect(eodMatches(report({ job_notes: [job({ nextStep: 'Arrange inspection', outstandingWorks: 'Seals', description: 'Entrance door' })] }), 'inspection seals entrance')).toBe(true);
  });
});
