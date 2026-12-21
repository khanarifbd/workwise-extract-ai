import { describe, expect, it } from 'vitest';
import { summariseTeamChanges, teamAlertText } from '@/lib/teamAlerts';

const door = (n: number) => ({ id: `d${n}`, jobNumber: `BAS-1-S${String(n).padStart(2, '0')}`, name: `Door ${n}`, address: '1 Example Road', parentJobId: 'p1' });

describe('alerts for assigning several jobs at once', () => {
  it('sends one alert to the team that gains 30 doors, not 30', () => {
    const changes = Array.from({ length: 30 }, (_, i) => ({ job: door(i + 1), before: {}, after: { team: 'Sam' } }));
    const alerts = summariseTeamChanges(changes);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ teamName: 'Sam', type: 'assigned' });
    expect(teamAlertText(alerts[0], 'door')).toEqual({
      title: '30 doors assigned',
      body: '30 doors at 1 Example Road (job #BAS-1) have been assigned to your team',
    });
  });

  it('tells the old team it lost the doors and the new team it gained them', () => {
    const changes = [1, 2].map((n) => ({ job: door(n), before: { team: 'Sam' }, after: { team: 'Devon' } }));
    const alerts = summariseTeamChanges(changes);
    expect(alerts.map((a) => `${a.type}:${a.teamName}:${a.jobs.length}`).sort()).toEqual(['assigned:Devon:2', 'unassigned:Sam:2']);
  });

  it('says nothing to a team that keeps its jobs', () => {
    const alerts = summariseTeamChanges([{ job: door(1), before: { team: 'Sam' }, after: { team: 'Sam', team2: 'Devon' } }]);
    expect(alerts.map((a) => a.teamName)).toEqual(['Devon']);
  });

  it('keeps the usual wording for a single job and lists unrelated jobs by number', () => {
    const one = summariseTeamChanges([{ job: door(1), before: {}, after: { team: 'Sam' } }])[0];
    expect(teamAlertText(one).title).toBe('New Job Assigned');
    const mixed = summariseTeamChanges(['A', 'B', 'C', 'D'].map((n) => ({ job: { id: n, jobNumber: n, name: n }, before: {}, after: { team: 'Sam' } })))[0];
    expect(teamAlertText(mixed).body).toBe('Jobs #A, #B, #C and 1 more have been assigned to your team');
  });
});
