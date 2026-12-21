// A team (identified by its phone access code's team id) sends or updates its
// End of Day report. One report per team per day: sending again replaces it.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { TEAM_PORTAL_CONTRACT } from "../_shared/contract.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const JobNote = z.object({
  jobId: z.string().uuid().nullish(),
  jobNumber: z.string().max(100).nullish(),
  address: z.string().max(500).nullish(),
  label: z.string().trim().min(1).max(300),
  note: z.string().max(4000).default(""),
  description: z.string().max(4000).default(""),
  nextStep: z.string().max(4000).default(""),
  outstandingWorks: z.string().max(4000).default(""),
  status: z.enum(["finished", "not_finished"]).nullish(),
});

const Body = z.object({
  teamId: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100),
  operativeName: z.string().trim().min(1).max(120),
  jobNotes: z.array(JobNote).max(100).default([]),
  generalNotes: z.string().max(8000).default(""),
  productivityIdeas: z.string().max(8000).default(""),
  signedOffBy: z.string().trim().min(1).max(120),
});

type LegacyLine = { jobId?: string; jobNumber?: string; address?: string; reason?: string };

/** Phones still on the previous app version send the old tick-list; read it as the new form. */
function fromLegacy(raw: Record<string, unknown>): Record<string, unknown> {
  if (raw.operativeName || !Array.isArray(raw.jobsVisited)) return raw;
  const done = new Set(((raw.jobsCompleted as LegacyLine[]) || []).map((j) => j.jobId));
  const reasons = new Map(((raw.jobsOpen as LegacyLine[]) || []).map((j) => [j.jobId, j.reason || ""]));
  const name = String(raw.submittedBy || raw.teamName || "Team");
  return {
    teamId: raw.teamId,
    operativeName: name,
    signedOffBy: name,
    jobNotes: (raw.jobsVisited as LegacyLine[]).map((j) => ({
      jobId: j.jobId,
      jobNumber: j.jobNumber,
      address: j.address,
      label: j.jobNumber || "Job",
      note: reasons.get(j.jobId) || "",
      status: done.has(j.jobId) ? "finished" : "not_finished",
    })),
    generalNotes: [raw.openReasons, raw.generalNotes].filter(Boolean).join("\n\n"),
    productivityIdeas: "",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let raw: Record<string, unknown>;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const parsed = Body.safeParse(fromLegacy(raw || {}));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const report = parsed.data;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: team } = await supabase
      .from("team_access_codes")
      .select("team_id, team_name")
      .eq("team_id", report.teamId)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    if (!team) return json({ error: "Invalid team" }, 403);

    const jobs = report.jobNotes.map((j) => ({
      jobId: j.jobId || null,
      jobNumber: j.jobNumber || null,
      address: j.address || null,
      label: j.label,
      note: j.note.trim(),
      description: j.description.trim(),
      nextStep: j.nextStep.trim(),
      outstandingWorks: j.outstandingWorks.trim(),
      status: j.status || null,
    }));
    const line = (j: typeof jobs[number]) => ({ jobId: j.jobId, jobNumber: j.jobNumber || j.label, address: j.address });

    const { data, error } = await supabase
      .from("eod_reports")
      .upsert(
        {
          team_id: team.team_id,
          team_name: team.team_name,
          contract: TEAM_PORTAL_CONTRACT,
          report_date: new Date().toISOString().slice(0, 10),
          operative_name: report.operativeName,
          job_notes: jobs,
          general_notes: report.generalNotes.trim(),
          productivity_ideas: report.productivityIdeas.trim(),
          signed_off_by: report.signedOffBy,
          submitted_by: report.operativeName,
          submitted_at: new Date().toISOString(),
          // A report sent again has changed, so the office sees it as new.
          read_at: null,
          read_by: null,
          // Kept in step for the older summaries that count these lists.
          jobs_visited: jobs.map(line),
          jobs_completed: jobs.filter((j) => j.status === "finished").map(line),
          jobs_open: jobs.filter((j) => j.status === "not_finished").map((j) => ({ ...line(j), reason: j.note })),
          open_reasons: "",
        },
        { onConflict: "team_id,report_date" },
      )
      .select("id, report_date, submitted_at")
      .single();
    if (error) throw error;

    return json({ success: true, report: data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("submit-eod-report error:", msg);
    return json({ error: "The report could not be saved. Please try again." }, 500);
  }
});
