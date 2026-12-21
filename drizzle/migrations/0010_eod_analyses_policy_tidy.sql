DROP POLICY "Admins manage EOD analyses" ON public.eod_analyses;
DROP POLICY "Viewers view EOD analyses" ON public.eod_analyses;

CREATE POLICY "Office reads EOD analyses" ON public.eod_analyses
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin((SELECT auth.uid())))
    OR (SELECT public.is_viewer((SELECT auth.uid())))
    OR (SELECT public.is_job_progressor((SELECT auth.uid())))
  );
CREATE POLICY "Admins add EOD analyses" ON public.eod_analyses
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE POLICY "Admins change EOD analyses" ON public.eod_analyses
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE POLICY "Admins delete EOD analyses" ON public.eod_analyses
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin((SELECT auth.uid()))));