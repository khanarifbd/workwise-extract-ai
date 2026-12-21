import { describe, expect, it } from 'vitest';
import { analysisState, MAX_ANALYSIS_REPORTS, periodStart, reportsToAnalyse, teamsInReports } from '@/lib/eodAnalysis';
import type { EodReport } from '@/lib/eodReport';
import { eodDigest, eodStats, type DigestReport } from '../../supabase/functions/analyse-eod-reports/digest';

const report = (id: string, team: string, day: string, extra: Partial<EodReport> = {}): EodReport => ({
  id, team_id: `team_${team.toLowerCase()}`, team_name: team, report_date: day, operative_name: team,
  job_notes: [], general_notes: null, productivity_ideas: null, signed_off_by: team,
  submitted_at: `${day}T17:30:00Z`, read_at: null, read_by: null, ...extra,
});

describe('choosing reports for analysis', () => {
  const reports = [
    report('a', 'Bartek', '2026-12-18'),
    report('b', 'Indika', '2026-12-19'),
    report('c', 'Bartek', '2026-12-21'),
  ];

  it('reads every team when none is picked', () => {
    expect(reportsToAnalyse(reports, { teams: [], excluded: [] }).map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });

  it('reads only the picked teams', () => {
    expect(reportsToAnalyse(reports, { teams: ['Bartek'], excluded: [] }).map((r) => r.id)).toEqual(['c', 'a']);
  });

  it('leaves out a report unticked by hand', () => {
    expect(reportsToAnalyse(reports, { teams: ['Bartek'], excluded: new Set(['c']) }).map((r) => r.id)).toEqual(['a']);
  });

  it('keeps the newest reports when there are too many', () => {
    const many = Array.from({ length: MAX_ANALYSIS_REPORTS + 5 }, (_, i) =>
      report(`r${i}`, 'Bartek', `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`));
    const chosen = reportsToAnalyse(many, { teams: [], excluded: [] });
    expect(chosen).toHaveLength(MAX_ANALYSIS_REPORTS);
    expect(chosen.some((r) => r.id === 'r0')).toBe(false);
    expect(chosen[0].id).toBe(`r${MAX_ANALYSIS_REPORTS + 4}`);
  });

  it('counts reports per team', () => {
    expect(teamsInReports(reports)).toEqual([{ name: 'Bartek', count: 2 }, { name: 'Indika', count: 1 }]);
  });

  it('counts today as the first day of a period', () => {
    expect(periodStart('2026-12-21', 7)).toBe('2026-12-15');
    expect(periodStart('2026-12-21', 1)).toBe('2026-12-21');
  });
});

describe('an analysis that never finished', () => {
  const now = new Date('2026-12-21T12:00:00Z').getTime();
  it('is still running within 8 minutes', () => {
    expect(analysisState({ status: 'running', created_at: '2026-12-21T11:55:00Z' }, now)).toBe('running');
  });
  it('reads as failed after 8 minutes', () => {
    expect(analysisState({ status: 'running', created_at: '2026-12-21T11:51:00Z' }, now)).toBe('failed');
  });
  it('stays ready once ready', () => {
    expect(analysisState({ status: 'ready', created_at: '2026-12-01T00:00:00Z' }, now)).toBe('ready');
  });
});

describe('figures given to the analyst', () => {
  const digestReports: DigestReport[] = [
    {
      id: '1', team_name: 'Bartek', report_date: '2026-12-18', operative_name: 'Bartek K', signed_off_by: 'Bartek K',
      submitted_at: '2026-12-18T17:00:00Z', general_notes: 'Waited for seals', productivity_ideas: 'Deliver seals the day before',
      job_notes: [
        { label: '12 Devon Road', status: 'finished', note: 'Hung door' },
        { label: '14 Devon Road', status: 'not_finished', outstandingWorks: 'Fit seals' },
      ],
    },
    {
      id: '2', team_name: 'Bartek', report_date: '2026-12-21', operative_name: 'Bartek K', signed_off_by: 'Bartek K',
      submitted_at: '2026-12-21T18:00:00Z', general_notes: null, productivity_ideas: null,
      job_notes: [{ label: '14 Devon Road', status: 'finished', note: 'Fitted seals' }],
    },
  ];

  it('counts reports, days, jobs and finished jobs', () => {
    const stats = eodStats(digestReports);
    expect(stats).toMatchObject({ reports: 2, days: 2, jobs: 3, finished: 2, notFinished: 1 });
    expect(stats.teams).toEqual([
      { team: 'Bartek', reports: 2, jobs: 3, finished: 2, notFinished: 1, withOutstanding: 1, ideas: 1, averageSent: '17:30' },
    ]);
  });

  it('gives the reports oldest first with every guided heading', () => {
    const { text, used } = eodDigest([digestReports[1], digestReports[0]]);
    expect(used.map((r) => r.id)).toEqual(['1', '2']);
    expect(text.indexOf('2026-12-18')).toBeLessThan(text.indexOf('2026-12-21'));
    expect(text).toContain('Outstanding works: Fit seals');
    expect(text).toContain("Operative's productivity idea: Deliver seals the day before");
    expect(text).toContain('Status: Not finished');
  });
});
