ALTER TABLE public.categories ADD COLUMN contract text NOT NULL DEFAULT 'nph';
ALTER TABLE public.categories ADD CONSTRAINT categories_contract_check CHECK (contract IN ('nph','basildon'));
ALTER TABLE public.categories DROP CONSTRAINT categories_slug_key;
ALTER TABLE public.categories ADD CONSTRAINT categories_contract_slug_key UNIQUE (contract, slug);

ALTER TABLE public.jobs ADD COLUMN contract text NOT NULL DEFAULT 'nph';
ALTER TABLE public.jobs ADD CONSTRAINT jobs_contract_check CHECK (contract IN ('nph','basildon'));
CREATE INDEX idx_jobs_contract_active_date_id ON public.jobs (contract, date_issued DESC, id DESC) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.set_job_contract_from_category()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_contract text;
BEGIN
  IF NEW.category_id IS NOT NULL THEN
    SELECT contract INTO v_contract FROM public.categories WHERE id = NEW.category_id;
    IF v_contract IS NOT NULL THEN
      NEW.contract := v_contract;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    -- a job that loses its stream stays in the contract it was in
    NEW.contract := OLD.contract;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_job_contract
BEFORE INSERT OR UPDATE OF category_id, contract ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.set_job_contract_from_category();

INSERT INTO public.categories (name, slug, color, sort_order, contract)
SELECT c.name, c.slug, c.color, c.sort_order, 'basildon'
FROM public.categories c
WHERE c.contract = 'nph'
  AND c.slug IN ('dm-jobs','a--a','fans','insulation','roofing','flooring','firedoor');

INSERT INTO public.category_guidelines (category_id, content, mobile_content, updated_by)
SELECT b.id, g.content, g.mobile_content, g.updated_by
FROM public.category_guidelines g
JOIN public.categories n ON n.id = g.category_id AND n.contract = 'nph'
JOIN public.categories b ON b.slug = n.slug AND b.contract = 'basildon';