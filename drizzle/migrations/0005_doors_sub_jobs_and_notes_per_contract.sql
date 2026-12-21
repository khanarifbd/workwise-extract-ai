ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS parent_job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_jobs_parent_job_id ON public.jobs(parent_job_id) WHERE parent_job_id IS NOT NULL;

ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS allows_sub_jobs boolean NOT NULL DEFAULT false;

INSERT INTO public.categories (name, slug, color, sort_order, contract, allows_sub_jobs)
VALUES ('Doors', 'doors', '#B45309', 3, 'basildon', true)
ON CONFLICT DO NOTHING;

ALTER TABLE public.admin_personal_notes ADD COLUMN IF NOT EXISTS contract text NOT NULL DEFAULT 'nph' CHECK (contract IN ('nph','basildon'));
ALTER TABLE public.ops_manager_notes ADD COLUMN IF NOT EXISTS contract text NOT NULL DEFAULT 'nph' CHECK (contract IN ('nph','basildon'));
CREATE INDEX IF NOT EXISTS idx_admin_personal_notes_contract ON public.admin_personal_notes(contract, admin_name);
CREATE INDEX IF NOT EXISTS idx_ops_manager_notes_contract ON public.ops_manager_notes(contract, created_at DESC);

CREATE OR REPLACE FUNCTION public.sync_sub_jobs_with_parent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- deleting the main job removes its sub-jobs with it
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    UPDATE public.jobs SET deleted_at = NEW.deleted_at
    WHERE parent_job_id = NEW.id AND deleted_at IS NULL;
  -- restoring it brings back the sub-jobs that were removed with it
  ELSIF NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL THEN
    UPDATE public.jobs SET deleted_at = NULL
    WHERE parent_job_id = NEW.id AND deleted_at = OLD.deleted_at;
  END IF;
  -- sub-jobs stay in the same category as the main job
  IF NEW.category_id IS DISTINCT FROM OLD.category_id AND NEW.category_id IS NOT NULL THEN
    UPDATE public.jobs SET category_id = NEW.category_id
    WHERE parent_job_id = NEW.id AND category_id IS DISTINCT FROM NEW.category_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_sub_jobs_with_parent ON public.jobs;
CREATE TRIGGER trg_sync_sub_jobs_with_parent
AFTER UPDATE OF deleted_at, category_id ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.sync_sub_jobs_with_parent();