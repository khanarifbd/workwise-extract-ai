CREATE TABLE public.eod_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract text NOT NULL CHECK (contract IN ('nph','basildon')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','ready','failed')),
  team_names text[] NOT NULL DEFAULT '{}',
  report_ids uuid[] NOT NULL DEFAULT '{}',
  report_count integer NOT NULL DEFAULT 0,
  date_from date,
  date_to date,
  title text,
  content jsonb,
  error text,
  requested_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX eod_analyses_contract_created_idx ON public.eod_analyses (contract, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.eod_analyses TO authenticated;
GRANT ALL ON public.eod_analyses TO service_role;

ALTER TABLE public.eod_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage EOD analyses" ON public.eod_analyses
  FOR ALL TO authenticated
  USING ((SELECT public.is_admin(auth.uid())))
  WITH CHECK ((SELECT public.is_admin(auth.uid())));

CREATE POLICY "Viewers view EOD analyses" ON public.eod_analyses
  FOR SELECT TO authenticated
  USING ((SELECT public.is_viewer(auth.uid())) OR (SELECT public.is_job_progressor(auth.uid())));

ALTER PUBLICATION supabase_realtime ADD TABLE public.eod_analyses;