// Turns the chosen End of Day reports into the text the analyst reads, and
// counts the plain figures (reports, jobs, finished) so they are never guessed.
// No Deno imports here, so the office tests can run this file too.

export interface DigestJob {
  jobNumber?: string | null;
  label?: string | null;
  address?: string | null;
  note?: string | null;
  description?: string | null;
  nextStep?: string | null;
  outstandingWorks?: string | null;
  status?: 'finished' | 'not_finished' | null;
}

export interface DigestReport {
  id: string;
  team_name: string;
  report_date: string;
  operative_name: string | null;
  job_notes: DigestJob[] | null;
  general_notes: string | null;
  productivity_ideas: string | null;
  signed_off_by: string | null;
  submitted_at: string;
}

export interface EodTeamStats {
  team: string;
  reports: number;
  jobs: number;
  finished: number;
  notFinished: number;
  withOutstanding: number;
  ideas: number;
  /** Average time of day the report was sent, GMT, as HH:mm. */
  averageSent: string;
}

export interface EodStats {
  reports: number;
  days: number;
  jobs: number;
  finished: number;
  notFinished: number;
  teams: EodTeamStats[];
}

/** The most reports one analysis reads. */
export const MAX_ANALYSIS_REPORTS = 200;
const MAX_DIGEST_CHARS = 240_000;
const MAX_FIELD_CHARS = 1200;

const has = (s?: string | null) => !!s && s.trim() !== '';
const clip = (s?: string | null) => (s || '').trim().replace(/\s+/g, ' ').slice(0, MAX_FIELD_CHARS);
const minutesOfDay = (iso: string) => {
  const d = new Date(iso);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const asTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.round(minutes % 60)).padStart(2, '0')}`;

export function eodStats(reports: DigestReport[]): EodStats {
  const teams = new Map<string, EodTeamStats & { sentTotal: number }>();
  for (const r of reports) {
    let t = teams.get(r.team_name);
    if (!t) {
      t = { team: r.team_name, reports: 0, jobs: 0, finished: 0, notFinished: 0, withOutstanding: 0, ideas: 0, averageSent: '', sentTotal: 0 };
      teams.set(r.team_name, t);
    }
    t.reports += 1;
    t.sentTotal += minutesOfDay(r.submitted_at);
    if (has(r.productivity_ideas)) t.ideas += 1;
    for (const j of r.job_notes || []) {
      t.jobs += 1;
      if (j.status === 'finished') t.finished += 1;
      if (j.status === 'not_finished') t.notFinished += 1;
      if (has(j.outstandingWorks)) t.withOutstanding += 1;
    }
  }
  const list = [...teams.values()]
    .map(({ sentTotal, ...t }) => ({ ...t, averageSent: asTime(Math.floor(sentTotal / t.reports)) }))
    .sort((a, b) => a.team.localeCompare(b.team));
  return {
    reports: reports.length,
    days: new Set(reports.map((r) => r.report_date)).size,
    jobs: list.reduce((n, t) => n + t.jobs, 0),
    finished: list.reduce((n, t) => n + t.finished, 0),
    notFinished: list.reduce((n, t) => n + t.notFinished, 0),
    teams: list,
  };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (day: string) => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];

function reportText(r: DigestReport): string {
  const lines = [
    `## ${r.report_date} (${weekday(r.report_date)}) | Team: ${r.team_name} | Operative: ${r.operative_name || r.team_name} | Sent ${asTime(minutesOfDay(r.submitted_at))} GMT`,
  ];
  if (has(r.general_notes)) lines.push(`Report on the day: ${clip(r.general_notes)}`);
  const jobs = r.job_notes || [];
  if (jobs.length === 0) lines.push('No individual jobs detailed.');
  jobs.forEach((j, i) => {
    const title = [j.jobNumber ? `#${j.jobNumber}` : '', j.label, j.address].filter(has).join(' · ') || 'Job';
    const status = j.status === 'finished' ? 'Finished' : j.status === 'not_finished' ? 'Not finished' : 'Not stated';
    lines.push(`Job ${i + 1}: ${clip(title)} | Status: ${status}`);
    if (has(j.description)) lines.push(`  Description: ${clip(j.description)}`);
    if (has(j.note)) lines.push(`  Work carried out: ${clip(j.note)}`);
    if (has(j.nextStep)) lines.push(`  Next step: ${clip(j.nextStep)}`);
    if (has(j.outstandingWorks)) lines.push(`  Outstanding works: ${clip(j.outstandingWorks)}`);
  });
  if (has(r.productivity_ideas)) lines.push(`Operative's productivity idea: ${clip(r.productivity_ideas)}`);
  return lines.join('\n');
}

/**
 * The reports as text, oldest first so trends read in order. When there is too
 * much to read, the oldest reports are left out and `used` says which were read.
 */
export function eodDigest(reports: DigestReport[]): { text: string; used: DigestReport[] } {
  const newestFirst = [...reports]
    .sort((a, b) => b.report_date.localeCompare(a.report_date) || b.submitted_at.localeCompare(a.submitted_at))
    .slice(0, MAX_ANALYSIS_REPORTS);
  const used: DigestReport[] = [];
  const parts: string[] = [];
  let size = 0;
  for (const r of newestFirst) {
    const text = reportText(r);
    if (used.length > 0 && size + text.length > MAX_DIGEST_CHARS) break;
    used.push(r);
    parts.push(text);
    size += text.length;
  }
  return { text: parts.reverse().join('\n\n'), used: used.reverse() };
}
