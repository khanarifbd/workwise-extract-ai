DROP TRIGGER IF EXISTS job_changes_notification_trigger ON public.jobs;
CREATE TRIGGER job_changes_notification_trigger
  AFTER INSERT OR UPDATE OF team, status ON public.jobs
  FOR EACH ROW
  WHEN (current_setting('app.skip_job_notify', true) IS DISTINCT FROM '1')
  EXECUTE FUNCTION public.notify_job_changes();

-- Set the teams of many jobs in one go. _changes is a list of
-- {"id": job id, "team": name or null, "team2": name or null}.
-- The per-job alert is skipped: the app sends one combined alert per team.
CREATE OR REPLACE FUNCTION public.bulk_update_job_teams(_changes jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE changed integer;
BEGIN
  PERFORM set_config('app.skip_job_notify', '1', true);
  WITH done AS (
    UPDATE public.jobs j
    SET team = c.team, team2 = c.team2
    FROM jsonb_to_recordset(_changes) AS c(id uuid, team text, team2 text)
    WHERE j.id = c.id
    RETURNING 1
  )
  SELECT count(*) INTO changed FROM done;
  PERFORM set_config('app.skip_job_notify', '', true);
  RETURN changed;
END $$;

REVOKE ALL ON FUNCTION public.bulk_update_job_teams(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_update_job_teams(jsonb) TO authenticated, service_role;