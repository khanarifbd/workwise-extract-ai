// A team adds a variation (extra work found on site) from the phone. The
// variation is a full job with its own number, filed under the main job.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { TEAM_PORTAL_CONTRACT } from "../_shared/contract.ts";
import { MAX_VARIATIONS_PER_JOB, nextVariationNumber, variationRow, type VariationSource } from "./variation.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  teamId: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(100),
  jobId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  details: z.string().trim().max(4000).default(""),
});

const SOURCE_COLUMNS = "id, job_number, name, address, phone_number, category_id, team, team2, booked_date, parent_job_id, contract, deleted_at";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please give the variation a short title.", fields: parsed.error.flatten().fieldErrors }, 400);
    const { teamId, jobId, title, details } = parsed.data;

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: team } = await supabase
      .from("team_access_codes")
      .select("team_name")
      .eq("team_id", teamId)
      .eq("is_active", true)
      .maybeSingle();
    if (!team) return json({ error: "Invalid team session" }, 401);
    const teamName = team.team_name as string;

    const { data: source } = await supabase.from("jobs").select(SOURCE_COLUMNS).eq("id", jobId).maybeSingle();
    if (!source || source.deleted_at || source.contract !== TEAM_PORTAL_CONTRACT) return json({ error: "Job not found" }, 404);
    if (source.team !== teamName && source.team2 !== teamName) {
      return json({ error: "You can only add a variation to a job that is on your list." }, 403);
    }

    let main = source;
    if (source.parent_job_id) {
      const { data: parent } = await supabase.from("jobs").select(SOURCE_COLUMNS).eq("id", source.parent_job_id).maybeSingle();
      if (parent && !parent.deleted_at) main = parent;
    }

    const now = new Date().toISOString();
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: taken, error: takenError } = await supabase
        .from("jobs")
        .select("job_number")
        .ilike("job_number", `${main.job_number.replace(/[\\%_]/g, "\\$&")}-V%`)
        .limit(1000);
      if (takenError) throw takenError;
      const numbers = (taken || []).map((r: { job_number: string }) => r.job_number);
      if (numbers.length >= MAX_VARIATIONS_PER_JOB) {
        return json({ error: "This job already has the most variations it can hold. Please call the office." }, 409);
      }

      const row = variationRow({
        source: source as VariationSource,
        main: main as VariationSource,
        jobNumber: nextVariationNumber(main.job_number, numbers),
        title,
        details,
        teamName,
        now,
      });
      const { data: created, error } = await supabase.from("jobs").insert(row).select("*").single();
      if (!error && created) {
        console.log(`Variation ${created.job_number} added by ${teamName} under ${main.job_number}`);
        return json({ success: true, job: created });
      }
      // Someone else took the number a moment ago: pick the next one
      if (error?.code !== "23505") throw error;
    }
    return json({ error: "Could not number the variation. Please try again." }, 409);
  } catch (error) {
    console.error("create-team-variation failed:", error instanceof Error ? error.message : error);
    return json({ error: "Could not add the variation. Please try again." }, 500);
  }
});
