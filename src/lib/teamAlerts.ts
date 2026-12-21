// Phone alerts for team changes made to several jobs at once. One alert per
// team says how many jobs it gained or lost, instead of one alert per job.

import { mainJobNumberOf } from '@/lib/subJobs';

type AlertJob = { id: string; jobNumber: string; name?: string | null; address?: string | null; parentJobId?: string | null };
type Teams = { team?: string | null; team2?: string | null };

export interface TeamChange { job: AlertJob; before: Teams; after: Teams }
export interface TeamAlert { teamName: string; type: 'assigned' | 'unassigned'; jobs: AlertJob[] }

const teamsOf = (t: Teams) => [t.team, t.team2].filter((x): x is string => !!x && x.trim() !== '');

/** Which teams gained or lost which jobs. A team that keeps a job hears nothing. */
export function summariseTeamChanges(changes: TeamChange[]): TeamAlert[] {
  const alerts = new Map<string, TeamAlert>();
  const add = (teamName: string, type: TeamAlert['type'], job: AlertJob) => {
    const key = `${type}:${teamName}`;
    const alert = alerts.get(key);
    if (alert) alert.jobs.push(job);
    else alerts.set(key, { teamName, type, jobs: [job] });
  };
  for (const { job, before, after } of changes) {
    const was = teamsOf(before);
    const now = teamsOf(after);
    now.filter((t) => !was.includes(t)).forEach((t) => add(t, 'assigned', job));
    was.filter((t) => !now.includes(t)).forEach((t) => add(t, 'unassigned', job));
  }
  return [...alerts.values()];
}

/** The words of one alert. `subJobWord` is what a sub-job is called, e.g. "door". */
export function teamAlertText(alert: TeamAlert, subJobWord = 'job'): { title: string; body: string } {
  const { jobs, type } = alert;
  const assigned = type === 'assigned';
  const tail = assigned ? 'assigned to your team' : 'removed from your team';
  if (jobs.length === 1) {
    const job = jobs[0];
    return {
      title: assigned ? 'New Job Assigned' : 'Job Unassigned',
      body: `Job #${job.jobNumber} - ${job.name ?? ''} has been ${tail}`,
    };
  }
  const parents = new Set(jobs.map((j) => j.parentJobId || ''));
  const oneAddress = parents.size === 1 && !parents.has('');
  if (oneAddress) {
    const where = jobs[0].address ? ` at ${jobs[0].address}` : '';
    return {
      title: assigned ? `${jobs.length} ${subJobWord}s assigned` : `${jobs.length} ${subJobWord}s removed`,
      body: `${jobs.length} ${subJobWord}s${where} (job #${mainJobNumberOf(jobs[0].jobNumber)}) have been ${tail}`,
    };
  }
  const shown = jobs.slice(0, 3).map((j) => `#${j.jobNumber}`).join(', ');
  const more = jobs.length > 3 ? ` and ${jobs.length - 3} more` : '';
  return {
    title: assigned ? `${jobs.length} jobs assigned` : `${jobs.length} jobs removed`,
    body: `Jobs ${shown}${more} have been ${tail}`,
  };
}
