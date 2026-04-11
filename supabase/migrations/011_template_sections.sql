-- 011_template_sections.sql
-- Sections defined by the designer within a template.
-- fields_definition: array of { key, label, type: 'text'|'url'|'image', hint }
-- ai_prompt: instructions for Claude when generating slides from inputs

CREATE TABLE IF NOT EXISTS template_sections (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id       UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  order_index       INTEGER NOT NULL DEFAULT 0,
  name              TEXT NOT NULL,
  type              TEXT NOT NULL DEFAULT 'dynamic'
                      CHECK (type IN ('static', 'dynamic')),
  fields_definition JSONB NOT NULL DEFAULT '[]',
  ai_prompt         TEXT NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_template_sections_template ON template_sections(template_id);

ALTER TABLE template_sections ENABLE ROW LEVEL SECURITY;

-- RLS Policies (drop-then-create pattern for idempotency, since Postgres lacks CREATE POLICY IF NOT EXISTS)
DROP POLICY IF EXISTS "template_sections_select" ON template_sections;
CREATE POLICY "template_sections_select" ON template_sections
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN templates t ON t.id = template_sections.template_id
      WHERE t.project_id = pm.project_id
        AND pm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "template_sections_insert" ON template_sections;
CREATE POLICY "template_sections_insert" ON template_sections
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN templates t ON t.id = template_sections.template_id
      WHERE t.project_id = pm.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

DROP POLICY IF EXISTS "template_sections_update" ON template_sections;
CREATE POLICY "template_sections_update" ON template_sections
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN templates t ON t.id = template_sections.template_id
      WHERE t.project_id = pm.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN templates t ON t.id = template_sections.template_id
      WHERE t.project_id = pm.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

DROP POLICY IF EXISTS "template_sections_delete" ON template_sections;
CREATE POLICY "template_sections_delete" ON template_sections
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN templates t ON t.id = template_sections.template_id
      WHERE t.project_id = pm.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );
