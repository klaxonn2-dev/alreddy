-- 010_templates.sql
-- Formal migration for the templates table (referenced in code but previously created ad-hoc).
-- Uses IF NOT EXISTS + ADD COLUMN IF NOT EXISTS so it is safe to run on a DB that already
-- has the table from an earlier manual migration.

CREATE TABLE IF NOT EXISTS templates (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL,
  accent      TEXT NOT NULL DEFAULT 'coral',
  created_by  UUID REFERENCES presentation_users(id),
  created_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, slug)
);

-- team_configs: array of { name, accent, cover_url }
ALTER TABLE templates ADD COLUMN IF NOT EXISTS team_configs JSONB NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_templates_project ON templates(project_id);

ALTER TABLE templates ENABLE ROW LEVEL SECURITY;

-- RLS Policies (drop-then-create pattern for idempotency, since Postgres lacks CREATE POLICY IF NOT EXISTS)
DROP POLICY IF EXISTS "templates_select" ON templates;
CREATE POLICY "templates_select" ON templates
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "templates_insert" ON templates;
CREATE POLICY "templates_insert" ON templates
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

DROP POLICY IF EXISTS "templates_update" ON templates;
CREATE POLICY "templates_update" ON templates
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

DROP POLICY IF EXISTS "templates_delete" ON templates;
CREATE POLICY "templates_delete" ON templates
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );
