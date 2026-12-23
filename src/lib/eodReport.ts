// The End of Day (EOD) report a team sends from the phone, and how the office
// lists it. It is a report on the day as a whole, sent every day whether or not
// the team had jobs; detail on particular jobs is an optional extra. The rules for what a report must hold live here so the phone form,
// the office screen and the tests agree.

export type EodJobStatus = 'finished' | 'not_finished';

/** One job the operative wrote about. `label` is what the job is called on screen. */
export interface EodJobNote {
  key: string;
  jobId?: string | null;
  jobNumber?: string | null;
  address?: string | null;
  label: string;
  note: string;
  description?: string;
  nextStep?: string;
  outstandingWorks?: string;
  status?: EodJobStatus | null;
}

export interface EodDraft {
  operativeName: string;
  jobNotes: EodJobNote[];
  generalNotes: string;
  productivityIdeas: string;
  signedOffBy: string;
}

/** A report as stored. */
export interface EodReport {
  id: string;
  team_id: string;
  team_name: string;
  report_date: string;
  operative_name: string | null;
  job_notes: Omit<EodJobNote, 'key'>[] | null;
  general_notes: string | null;
  productivity_ideas: string | null;
  signed_off_by: string | null;
  submitted_at: string;
  read_at: string | null;
  read_by: string | null;
}

export const emptyEodDraft = (operativeName = ''): EodDraft => ({
  operativeName,
  jobNotes: [],
  generalNotes: '',
  productivityIdeas: '',
  signedOffBy: '',
});

let keySeed = 0;
export const newEodKey = () => `j${Date.now().toString(36)}${(keySeed++).toString(36)}`;

const has = (s?: string | null) => !!s && s.trim() !== '';

/** A job line the operative has not touched at all: it is dropped, not sent. */
const hasJobText = (j: EodJobNote) => [j.note, j.description, j.nextStep, j.outstandingWorks].some(has);
const isBlank = (j: EodJobNote) => !has(j.label) && !has(j.jobNumber) && !hasJobText(j) && !j.status;

/** What still stops the report being sent, in the words shown to the operative. Empty when it can go. */
export function eodProblems(draft: EodDraft): string[] {
  const problems: string[] = [];
  if (!has(draft.operativeName)) problems.push('Add your name.');
  const jobs = draft.jobNotes.filter((j) => !isBlank(j));
  for (const j of jobs) {
    if (!has(j.label) && !has(j.jobNumber)) problems.push('Say which job one of your notes is about.');
    else if (!hasJobText(j) && !j.status) problems.push(`Add a note for ${eodJobTitle(j)}, or remove it.`);
  }
  if (jobs.length === 0 && !has(draft.generalNotes)) problems.push('Write your report on the day.');
  if (!has(draft.signedOffBy)) problems.push('Sign off the report.');
  return [...new Set(problems)];
}

/** The report as it is sent: trimmed, with untouched job lines left out. */
export function eodPayload(draft: EodDraft) {
  return {
    operativeName: draft.operativeName.trim(),
    jobNotes: draft.jobNotes.filter((j) => !isBlank(j)).map((j) => ({
      jobId: j.jobId || null,
      jobNumber: j.jobNumber?.trim() || null,
      address: j.address?.trim() || null,
      label: (j.label.trim() || j.jobNumber?.trim() || '').slice(0, 300),
      note: j.note.trim(),
      description: j.description?.trim() || '',
      nextStep: j.nextStep?.trim() || '',
      outstandingWorks: j.outstandingWorks?.trim() || '',
      status: j.status || null,
    })),
    generalNotes: draft.generalNotes.trim(),
    productivityIdeas: draft.productivityIdeas.trim(),
    signedOffBy: draft.signedOffBy.trim(),
  };
}

export function eodJobTitle(j: Pick<EodJobNote, 'jobNumber' | 'label'>): string {
  const number = j.jobNumber?.trim();
  const label = j.label?.trim();
  if (number && label && label !== number) return `#${number} · ${label}`;
  if (number) return `#${number}`;
  return label || 'Job';
}

export function eodCounts(report: Pick<EodReport, 'job_notes'>) {
  const jobs = report.job_notes || [];
  return {
    jobs: jobs.length,
    finished: jobs.filter((j) => j.status === 'finished').length,
    notFinished: jobs.filter((j) => j.status === 'not_finished').length,
  };
}

/** A stored `YYYY-MM-DD` day as a local date, so it never slips a day by time zone. */
export function eodDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const MONTH_FORMAT = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

/** "Monday 21 December 2026" */
export const eodDayLabel = (day: string | Date) =>
  DAY_FORMAT.format(typeof day === 'string' ? eodDate(day) : day).replace(',', '');

export interface EodDay { date: string; reports: EodReport[]; unread: number }
export interface EodMonth { month: string; days: EodDay[] }

/** Reports catalogued by month, then day, newest first; within a day, newest sent first. */
export function catalogueEod(reports: EodReport[]): EodMonth[] {
  const byDay = new Map<string, EodReport[]>();
  for (const r of reports) {
    const list = byDay.get(r.report_date);
    if (list) list.push(r);
    else byDay.set(r.report_date, [r]);
  }
  const months: EodMonth[] = [];
  for (const date of [...byDay.keys()].sort().reverse()) {
    const dayReports = byDay.get(date)!.sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
    const month = MONTH_FORMAT.format(eodDate(date));
    const day: EodDay = { date, reports: dayReports, unread: dayReports.filter((r) => !r.read_at).length };
    const last = months[months.length - 1];
    if (last && last.month === month) last.days.push(day);
    else months.push({ month, days: [day] });
  }
  return months;
}

/** Does a report mention the search words anywhere a reader would look? */
export function eodMatches(report: EodReport, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const text = [
    report.team_name, report.operative_name, report.signed_off_by, report.general_notes, report.productivity_ideas,
    ...(report.job_notes || []).flatMap((j) => [j.jobNumber, j.label, j.address, j.note, j.description, j.nextStep, j.outstandingWorks]),
  ].filter(Boolean).join(' ').toLowerCase();
  return q.split(/\s+/).every((word) => text.includes(word));
}
