// The EOD Analyst: reads the End of Day reports the office chose and writes a
// management report on productivity, efficiency, behaviours and trends.
// Called from the "Analyse" button in the Genie's EOD REPORTS tab; admins only.
// The report is written in the background and saved to `eod_analyses`.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { streamResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway@0.3.8';
import type {} from '../_shared/ai-gateway/models.d.ts';
import { eodDigest, eodStats, MAX_ANALYSIS_REPORTS, type DigestReport } from './digest.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const bodySchema = z.object({
  contract: z.enum(['nph', 'basildon']),
  reportIds: z.array(z.string().uuid()).min(1).max(MAX_ANALYSIS_REPORTS),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const text = { type: 'string' } as const;
const list = (properties: Record<string, unknown>) => ({
  type: 'array',
  items: { type: 'object', additionalProperties: false, required: Object.keys(properties), properties },
});
const level = { type: 'string', enum: ['high', 'medium', 'low'] } as const;

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'keyFindings', 'productivity', 'behaviours', 'teams', 'blockers', 'teamIdeas', 'actions', 'confidence'],
  properties: {
    title: text,
    summary: text,
    keyFindings: { type: 'array', items: text },
    productivity: list({ title: text, evidence: text, recommendation: text, impact: level }),
    behaviours: list({ title: text, observation: text, teams: text, meaning: text, kind: { type: 'string', enum: ['positive', 'concern', 'neutral'] } }),
    teams: list({ team: text, strengths: text, concerns: text, recommendation: text }),
    blockers: list({ issue: text, evidence: text, fix: text }),
    teamIdeas: list({ idea: text, raisedBy: text, assessment: text }),
    actions: list({ action: text, owner: text, timeframe: text, priority: level }),
    confidence: text,
  },
} as const;

const instructions = `You are the EOD Analyst for Allsaints, a UK property maintenance and fire door contractor.
You have 25 years' experience as an operations manager and site manager, and you are a job productivity analyst who studies how teams work: their efficiency, behaviours, habits and trends.
You are reading End of Day (EOD) reports that site teams send from their phones. Each one is a general report on the team's day, sent every day whether or not the team had jobs. It holds the operative's report on the day, optionally detail on particular jobs (description, status, work carried out, next step, outstanding works), and sometimes the operative's own idea for raising productivity.

Write a report for Allsaints management. Its purpose is to help them raise productivity and efficiency, and to show them behaviours, habits and trends they would benefit from knowing about.

How to work:
- Use only what the reports say and the figures you are given. Never invent a number, a job, a name or an event.
- Back each point with evidence: name the team and the date, and quote or closely paraphrase the report.
- Look across days and teams for patterns: repeat visits, jobs left unfinished and why, waiting on materials, access or no-access problems, travel and sequencing, late or thin reporting, missing next steps, the same outstanding works carried from day to day, good habits worth copying.
- Job details are optional: a report with no jobs detailed is complete, not thin, and the job counts cover only the jobs operatives chose to detail, not all work done.
- Be fair to the operatives. Describe what the reports show, give the likely cause, and say when a point is only a possibility. Praise good practice plainly.
- Recommendations must be practical for a small contractor: say who should do what, and what it should save or prevent.
- When the evidence is thin (few reports, few days, short notes), say so and keep the conclusions modest. An empty list is better than a padded one.
- Plain UK English that a busy manager can read quickly. No jargon, no filler.
- State figures plainly ("7 reports over 4 days"); never write "the supplied figures" or refer to how you were given the information.

What goes where:
- title: a short title for this analysis (no dates).
- summary: 3 to 5 sentences giving the overall picture.
- keyFindings: the 3 to 6 points management most needs to know, one sentence each.
- productivity: ways to raise productivity and efficiency. evidence = what in the reports shows the problem or opportunity; recommendation = what to change; impact = how much it would help.
- behaviours: behaviours, habits and trends. observation = what is happening; teams = who it applies to; meaning = why it matters to management; kind = positive, concern or neutral.
- teams: one entry for each team in the reports: strengths, concerns, and one recommendation.
- blockers: things that repeatedly stop or slow work, with the evidence and the fix.
- teamIdeas: every productivity idea the operatives raised. raisedBy = team and date; assessment = whether it is worth doing and how.
- actions: the actions management should take, most important first. owner = the role that should do it (for example office, ops manager, team lead); timeframe = when.
- confidence: one or two sentences on how far these conclusions can be trusted given the amount and quality of the reports.`;

async function loadReports(supabase: ReturnType<typeof createClient>, contract: string, ids: string[]) {
  const reports: DigestReport[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await supabase
      .from('eod_reports')
      .select('id, team_name, report_date, operative_name, job_notes, general_notes, productivity_ideas, signed_off_by, submitted_at')
      .eq('contract', contract)
      .in('id', ids.slice(i, i + 50));
    if (error) throw error;
    reports.push(...((data || []) as unknown as DigestReport[]));
  }
  return reports;
}

async function writeAnalysis(id: string, digest: string, stats: ReturnType<typeof eodStats>) {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const fail = async (error: string) => {
    await admin.from('eod_analyses').update({ status: 'failed', error, completed_at: new Date().toISOString() }).eq('id', id);
  };
  try {
    const stream = await streamResponse({
      model: 'openai/gpt-6.1-sol',
      instructions,
      input: [{
        role: 'user',
        content: `Figures counted from these reports (use them as they are):\n${JSON.stringify(stats)}\n\nThe End of Day reports, oldest first:\n\n${digest}\n\nWrite the management report as JSON.`,
      }],
      text: { format: { type: 'json_schema', name: 'eod_analysis', schema, strict: true } },
    });
    let output = '';
    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') output += event.delta;
    }
    let content: Record<string, unknown>;
    try {
      content = JSON.parse(output);
    } catch {
      console.error('analyse-eod-reports: unreadable AI output', output.slice(0, 300));
      return await fail('The analyst did not return a readable report. Please try again.');
    }
    const title = typeof content.title === 'string' ? content.title.slice(0, 200) : null;
    const { error } = await admin
      .from('eod_analyses')
      .update({ status: 'ready', title, content: { ...content, stats }, error: null, completed_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  } catch (err) {
    if (err instanceof GatewayError) {
      console.error('analyse-eod-reports gateway error', err.code, err.httpStatus, err.message);
      if (err.httpStatus === 429) return await fail('The analyst is busy. Wait a minute and try again.');
      if (err.httpStatus === 402) return await fail('AI credits have run out. Add credits and try again.');
      return await fail('The analyst could not finish this report. Please try again.');
    }
    console.error('analyse-eod-reports error', err);
    await fail('Something went wrong while writing the report. Please try again.');
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: 'Unauthorized' }, 401);
    const { data: isAdmin } = await supabase.rpc('is_admin', { _user_id: user.id });
    if (!isAdmin) return json({ error: 'Only office admins can run an analysis.' }, 403);

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors }, 400);
    const { contract, reportIds } = parsed.data;

    // One analysis at a time per contract, so a double click cannot start two.
    const recently = new Date(Date.now() - 8 * 60 * 1000).toISOString();
    const { data: running } = await supabase
      .from('eod_analyses').select('id').eq('contract', contract).eq('status', 'running').gte('created_at', recently).limit(1);
    if (running && running.length > 0) return json({ error: 'An analysis is already being prepared. Wait for it to finish.' }, 409);

    const reports = await loadReports(supabase, contract, [...new Set(reportIds)]);
    if (reports.length === 0) return json({ error: 'None of the chosen reports could be found.' }, 400);

    const { text: digest, used } = eodDigest(reports);
    const stats = eodStats(used);
    const days = used.map((r) => r.report_date).sort();

    const { data: row, error: insertError } = await supabase
      .from('eod_analyses')
      .insert({
        contract,
        status: 'running',
        team_names: stats.teams.map((t) => t.team),
        report_ids: used.map((r) => r.id),
        report_count: used.length,
        date_from: days[0],
        date_to: days[days.length - 1],
        requested_by: user.email ?? null,
      })
      .select('id')
      .single();
    if (insertError || !row) throw insertError || new Error('Analysis could not be saved');

    EdgeRuntime.waitUntil(writeAnalysis(row.id, digest, stats));
    return json({ success: true, id: row.id, reportCount: used.length });
  } catch (err) {
    console.error('analyse-eod-reports error', err);
    return json({ error: 'The analysis could not be started.' }, 500);
  }
});
