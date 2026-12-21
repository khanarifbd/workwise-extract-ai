ALTER TABLE public.eod_reports
  ADD COLUMN IF NOT EXISTS operative_name text,
  ADD COLUMN IF NOT EXISTS job_notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS productivity_ideas text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS signed_off_by text,
  ADD COLUMN IF NOT EXISTS contract text NOT NULL DEFAULT 'basildon',
  ADD COLUMN IF NOT EXISTS read_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_by text;

ALTER TABLE public.eod_reports
  ADD CONSTRAINT eod_reports_contract_check CHECK (contract IN ('nph', 'basildon'));

CREATE INDEX IF NOT EXISTS eod_reports_contract_date_idx
  ON public.eod_reports (contract, report_date DESC, submitted_at DESC);

ALTER PUBLICATION supabase_realtime ADD TABLE public.eod_reports;