-- 012_section_fills.sql
-- A team's filled instance of a dynamic template section.
-- inputs: { [field_key]: value } matching the section's fields_definition
-- slides: generated slides array — same { type, data } shape as existing decks

CREATE TABLE IF NOT EXISTS section_fills (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_section_id UUID NOT NULL REFERENCES template_sections(id) ON DELETE CASCADE,
  team_name           TEXT NOT NULL,
  created_by          UUID REFERENCES presentation_users(id),
  status              TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'generating', 'ready')),
  inputs              JSONB NOT NULL DEFAULT '{}',
  slides              JSONB NOT NULL DEFAULT '[]',
  order_index         INTEGER NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_section_fills_section ON section_fills(template_section_id);

ALTER TABLE section_fills ENABLE ROW LEVEL SECURITY;

-- SELECT: any project member (3-hop join: section_fills → template_sections → templates → project_members)
DROP POLICY IF EXISTS "section_fills_select" ON section_fills;
CREATE POLICY "section_fills_select" ON section_fills FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
    )
  );

-- INSERT: any project member can create a fill
DROP POLICY IF EXISTS "section_fills_insert" ON section_fills;
CREATE POLICY "section_fills_insert" ON section_fills FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
    )
  );

-- UPDATE: own fill OR project admin
DROP POLICY IF EXISTS "section_fills_update" ON section_fills;
CREATE POLICY "section_fills_update" ON section_fills FOR UPDATE TO authenticated
  USING (
    section_fills.created_by IS NOT DISTINCT FROM auth.uid()
    OR EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  )
  WITH CHECK (
    section_fills.created_by IS NOT DISTINCT FROM auth.uid()
    OR EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );

-- DELETE: own fill OR project admin
DROP POLICY IF EXISTS "section_fills_delete" ON section_fills;
CREATE POLICY "section_fills_delete" ON section_fills FOR DELETE TO authenticated
  USING (
    section_fills.created_by IS NOT DISTINCT FROM auth.uid()
    OR EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );
