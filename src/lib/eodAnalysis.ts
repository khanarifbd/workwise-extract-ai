// Choosing which End of Day reports the analyst reads, and the shape of the
// report it writes. The rules live here so the dialog and the tests agree.
import type { EodReport } from '@/lib/eodReport';

/** The most reports one analysis reads; the newest are kept. */
export const MAX_ANALYSIS_REPORTS = 200;
/** An analysis still "running" after this long has stopped without finishing. */
export const ANALYSIS_STALLED_MS = 8 * 60 * 1000;

export type Level = 'high' | 'medium' | 'low';

export interface EodAnalysisStats {
  reports: number;
  days: number;
  jobs: number;
  finished: number;
  notFinished: number;
  teams: {
    team: string; reports: number; jobs: number; finished: number; notFinished: number;
    withOutstanding: number; ideas: number; averageSent: string;
  }[];
}

export interface EodAnalysisContent {
  title: string;
  summary: string;
  keyFindings: string[];
  productivity: { title: string; evidence: string; recommendation: string; impact: Level }[];
  behaviours: { title: string; observation: string; teams: string; meaning: string; kind: 'positive' | 'concern' | 'neutral' }[];
  teams: { team: string; strengths: string; concerns: string; recommendation: string }[];
  blockers: { issue: string; evidence: string; fix: string }[];
  teamIdeas: { idea: string; raisedBy: string; assessment: string }[];
  actions: { action: string; owner: string; timeframe: string; priority: Level }[];
  confidence: string;
  stats?: EodAnalysisStats;
}

export interface EodAnalysis {
  id: string;
  contract: string;
  status: 'running' | 'ready' | 'failed';
  team_names: string[];
  report_ids: string[];
  report_count: number;
  date_from: string | null;
  date_to: string | null;
  title: string | null;
  content: EodAnalysisContent | null;
  error: string | null;
  requested_by: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AnalysisChoice {
  /** Team names to include; empty means every team. */
  teams: string[];
  /** Reports unticked by hand. */
  excluded: Set<string> | string[];
}

/** The reports that go to the analyst: the chosen teams, minus any unticked, newest first, capped. */
export function reportsToAnalyse(reports: EodReport[], choice: AnalysisChoice): EodReport[] {
  const excluded = choice.excluded instanceof Set ? choice.excluded : new Set(choice.excluded);
  return reports
    .filter((r) => (choice.teams.length === 0 || choice.teams.includes(r.team_name)) && !excluded.has(r.id))
    .sort((a, b) => b.report_date.localeCompare(a.report_date) || b.submitted_at.localeCompare(a.submitted_at))
    .slice(0, MAX_ANALYSIS_REPORTS);
}

/** Team names in the reports with how many reports each sent, A to Z. */
export function teamsInReports(reports: EodReport[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of reports) counts.set(r.team_name, (counts.get(r.team_name) || 0) + 1);
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The first day of a "last N days" period that ends today (today counts as day 1). */
export function periodStart(today: string, days: number): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

/** What the office sees for an analysis: one that never finished reads as failed. */
export function analysisState(a: Pick<EodAnalysis, 'status' | 'created_at'>, now = Date.now()): EodAnalysis['status'] {
  if (a.status === 'running' && now - new Date(a.created_at).getTime() > ANALYSIS_STALLED_MS) return 'failed';
  return a.status;
}
