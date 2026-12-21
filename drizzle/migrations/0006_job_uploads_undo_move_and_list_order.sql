CREATE TABLE public.job_upload_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract text NOT NULL,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  label text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'upload',
  created_by uuid DEFAULT auth.uid(),
  created_by_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  undone_at timestamptz
);
CREATE INDEX job_upload_batches_contract_created_idx ON public.job_upload_batches (contract, created_at DESC);
CREATE INDEX job_upload_batches_category_idx ON public.job_upload_batches (category_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_upload_batches TO authenticated;
GRANT ALL ON public.job_upload_batches TO service_role;
ALTER TABLE public.job_upload_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and testers manage upload records" ON public.job_upload_batches
  FOR ALL TO authenticated
  USING ((SELECT public.is_admin(auth.uid())) OR (SELECT public.is_tester(auth.uid())))
  WITH CHECK ((SELECT public.is_admin(auth.uid())) OR (SELECT public.is_tester(auth.uid())));

ALTER TABLE public.jobs
  ADD COLUMN upload_batch_id uuid REFERENCES public.job_upload_batches(id) ON DELETE SET NULL,
  ADD COLUMN list_position integer;
CREATE INDEX idx_jobs_upload_batch_id ON public.jobs (upload_batch_id) WHERE upload_batch_id IS NOT NULL;

-- Recent uploads of one contract that still have jobs, newest first.
CREATE OR REPLACE FUNCTION public.list_job_uploads(_contract text, _limit integer DEFAULT 40)
RETURNS TABLE (
  id uuid, label text, kind text, created_at timestamptz, created_by_email text,
  category_id uuid, job_count bigint, main_count bigint, touched_count bigint,
  first_job_number text, first_address text
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT b.id, b.label, b.kind, b.created_at, b.created_by_email,
         s.category_id, s.job_count, s.main_count, s.touched_count, s.first_job_number, s.first_address
  FROM public.job_upload_batches b
  JOIN LATERAL (
    SELECT count(*) AS job_count,
           count(*) FILTER (WHERE j.parent_job_id IS NULL) AS main_count,
           count(*) FILTER (WHERE j.team IS NOT NULL OR j.team2 IS NOT NULL OR j.booked_date IS NOT NULL
             OR j.is_completed OR j.status = 'complete'
             OR (jsonb_typeof(j.attachments) = 'array' AND jsonb_array_length(j.attachments) > 0)) AS touched_count,
           (array_agg(j.category_id ORDER BY j.list_position NULLS LAST, j.job_number) FILTER (WHERE j.parent_job_id IS NULL))[1] AS category_id,
           (array_agg(j.job_number ORDER BY j.list_position NULLS LAST, j.job_number) FILTER (WHERE j.parent_job_id IS NULL))[1] AS first_job_number,
           (array_agg(j.address ORDER BY j.list_position NULLS LAST, j.job_number) FILTER (WHERE j.parent_job_id IS NULL))[1] AS first_address
    FROM public.jobs j
    WHERE j.upload_batch_id = b.id AND j.deleted_at IS NULL
  ) s ON s.job_count > 0
  WHERE b.contract = _contract AND b.undone_at IS NULL
  ORDER BY b.created_at DESC
  LIMIT LEAST(GREATEST(_limit, 1), 200);
$$;

-- Undo an upload: remove the jobs it created, the sub-jobs added under them
-- since, and the linked jobs made from them. Returns how many were removed.
CREATE OR REPLACE FUNCTION public.undo_job_upload(_batch_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE removed integer;
BEGIN
  WITH batch AS (
    SELECT id, linked_fan_job_id, linked_insulation_job_id, linked_roofing_job_id, linked_flooring_job_id, linked_fire_door_job_id
    FROM public.jobs WHERE upload_batch_id = _batch_id
  ), targets AS (
    SELECT id FROM batch
    UNION SELECT j.id FROM public.jobs j WHERE j.parent_job_id IN (SELECT id FROM batch)
    UNION SELECT l FROM batch, unnest(ARRAY[linked_fan_job_id, linked_insulation_job_id, linked_roofing_job_id, linked_flooring_job_id, linked_fire_door_job_id]) AS l WHERE l IS NOT NULL
  ), gone AS (
    DELETE FROM public.jobs WHERE id IN (SELECT id FROM targets) RETURNING 1
  )
  SELECT count(*) INTO removed FROM gone;
  UPDATE public.job_upload_batches SET undone_at = now() WHERE id = _batch_id;
  RETURN removed;
END $$;

-- Move an upload to another category of the same contract.
CREATE OR REPLACE FUNCTION public.move_job_upload(_batch_id uuid, _category_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE moved integer; batch_contract text; target_contract text;
BEGIN
  SELECT contract INTO batch_contract FROM public.job_upload_batches WHERE id = _batch_id;
  SELECT contract INTO target_contract FROM public.categories WHERE id = _category_id;
  IF batch_contract IS NULL OR target_contract IS NULL THEN
    RAISE EXCEPTION 'Upload or category not found';
  END IF;
  IF batch_contract <> target_contract THEN
    RAISE EXCEPTION 'An upload can only move within its own contract';
  END IF;
  WITH done AS (
    UPDATE public.jobs SET category_id = _category_id
    WHERE (upload_batch_id = _batch_id
           OR parent_job_id IN (SELECT id FROM public.jobs WHERE upload_batch_id = _batch_id))
      AND category_id IS DISTINCT FROM _category_id
    RETURNING 1
  )
  SELECT count(*) INTO moved FROM done;
  UPDATE public.job_upload_batches SET category_id = _category_id WHERE id = _batch_id;
  RETURN moved;
END $$;

REVOKE ALL ON FUNCTION public.list_job_uploads(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undo_job_upload(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.move_job_upload(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_job_uploads(text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.undo_job_upload(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.move_job_upload(uuid, uuid) TO authenticated, service_role;