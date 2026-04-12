-- 016_fix_presentations_rls.sql
-- Fix presentations RLS: use IS NOT DISTINCT FROM for nullable created_by comparison
-- This handles the case where created_by is NULL

DROP POLICY IF EXISTS "presentations_update" ON presentations;
CREATE POLICY "presentations_update" ON presentations
  FOR UPDATE TO authenticated
  USING (
    presentations.created_by IS NOT DISTINCT FROM auth.uid()
    OR EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = presentations.project_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  )
  WITH CHECK (
    presentations.created_by IS NOT DISTINCT FROM auth.uid()
    OR EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = presentations.project_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "presentations_delete" ON presentations;
CREATE POLICY "presentations_delete" ON presentations
  FOR DELETE TO authenticated
  USING (
    presentations.created_by IS NOT DISTINCT FROM auth.uid()
    OR EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = presentations.project_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );
