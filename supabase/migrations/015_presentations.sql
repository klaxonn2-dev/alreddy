-- 015_presentations.sql
-- Presentation instances: one row per "real" presentation created from a template.
-- No status field — presentations are always editable (before, during, after live session).

CREATE TABLE IF NOT EXISTS presentations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id      UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  project_id       UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  source           TEXT NOT NULL DEFAULT 'manual'
                     CHECK (source IN ('manual', 'scheduled')),
  scheduled_for    TIMESTAMPTZ,
  template_version INTEGER NOT NULL DEFAULT 1,
  created_by       UUID REFERENCES presentation_users(id),
  created_at       TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_presentations_project  ON presentations(project_id);
CREATE INDEX IF NOT EXISTS idx_presentations_template ON presentations(template_id);

-- Bind section_fills to a specific presentation instance
ALTER TABLE section_fills
  ADD COLUMN IF NOT EXISTS presentation_id UUID REFERENCES presentations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_section_fills_presentation ON section_fills(presentation_id);

ALTER TABLE presentations ENABLE ROW LEVEL SECURITY;

-- SELECT: any project member
DROP POLICY IF EXISTS "presentations_select" ON presentations;
CREATE POLICY "presentations_select" ON presentations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = presentations.project_id
        AND pm.user_id = auth.uid()
    )
  );

-- INSERT: any project member
DROP POLICY IF EXISTS "presentations_insert" ON presentations;
CREATE POLICY "presentations_insert" ON presentations
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = presentations.project_id
        AND pm.user_id = auth.uid()
    )
  );

-- UPDATE: creator or project admin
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

-- DELETE: creator or project admin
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
