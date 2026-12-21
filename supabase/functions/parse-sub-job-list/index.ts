// Organises an uploaded job list (text taken from a PDF or a spreadsheet) into
// main jobs, each with its sub-jobs (for example one address with its doors).
// Called from the office Genie's "Upload job list" dialog; admins only.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { streamResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway@0.3.8';
import type {} from '../_shared/ai-gateway/models.d.ts';

const bodySchema = z.object({
  text: z.string().min(5).max(20000),
  label: z.string().min(1).max(30).default('door'),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['jobs'],
  properties: {
    jobs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['jobNumber', 'name', 'phoneNumber', 'address', 'description', 'subJobs'],
        properties: {
          jobNumber: { type: 'string' },
          name: { type: 'string' },
          phoneNumber: { type: 'string' },
          address: { type: 'string' },
          description: { type: 'string' },
          subJobs: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'description'],
              properties: { name: { type: 'string' }, description: { type: 'string' } },
            },
          },
        },
      },
    },
  },
} as const;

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
    if (!isAdmin) return json({ error: 'Forbidden' }, 403);

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors }, 400);
    const { text, label } = parsed.data;

    const instructions = `You organise job lists for a UK property maintenance contractor.
The text is part of a job list taken from a PDF or spreadsheet. It holds MAIN JOBS (one per property address / works order), and each main job holds one or more SUB-JOBS (one per ${label}).

Return every main job in the order it appears, with:
- jobNumber: the works order / job number / reference for the main job exactly as written, or "" when none is given. Never invent one.
- name: the tenant or contact name, or "".
- phoneNumber: the phone number, or "".
- address: the full property address, or "".
- description: the overall description of the works at that address (not the detail of one ${label}), or "".
- subJobs: one entry per ${label} at that address, in order. name is a short label for that ${label} (for example its location or reference, such as "Front entrance door" or "Door 3 - Kitchen"); description is the works required for that ${label}, in full, without repeating the address.

Rules:
- Rows or lines that share a job number or address belong to the same main job. A row with no job number and no address continues the main job above it.
- Copy wording from the text; do not summarise away detail and do not add works that are not there.
- Ignore page headers, footers, page numbers, totals and column headings.
- If a main job lists no separate ${label}s, return it with an empty subJobs list.
- If the text starts part-way through a main job, still return that main job with whatever identifies it.`;

    const stream = await streamResponse({
      model: 'openai/gpt-6.1-sol',
      instructions,
      input: [{ role: 'user', content: `Organise this job list and return it as JSON.\n\n${text}` }],
      text: { format: { type: 'json_schema', name: 'job_list', schema, strict: true } },
    });

    let output = '';
    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') output += event.delta;
    }

    let jobs: unknown = [];
    try {
      jobs = JSON.parse(output)?.jobs ?? [];
    } catch {
      console.error('parse-sub-job-list: unreadable AI output', output.slice(0, 300));
      return json({ error: 'The list could not be read. Please try again.' }, 502);
    }
    return json({ success: true, jobs });
  } catch (err) {
    if (err instanceof GatewayError) {
      console.error('parse-sub-job-list gateway error', err.code, err.httpStatus, err.message);
      if (err.httpStatus === 429) return json({ error: 'The AI reader is busy. Wait a minute and try again.' }, 429);
      if (err.httpStatus === 402) return json({ error: 'AI credits have run out. Add credits and try again.' }, 402);
      return json({ error: 'The AI reader could not read this list.' }, 502);
    }
    console.error('parse-sub-job-list error', err);
    return json({ error: 'Failed to read the job list' }, 500);
  }
});
