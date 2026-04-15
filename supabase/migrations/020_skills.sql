-- supabase/migrations/020_skills.sql

CREATE TABLE skills (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  prompt      text NOT NULL,
  level       text NOT NULL CHECK (level IN ('service','org','project','presentation')),
  owner_id    uuid,
  enabled     boolean NOT NULL DEFAULT true,
  created_by  uuid REFERENCES auth.users,
  created_at  timestamptz DEFAULT now()
);

CREATE INDEX idx_skills_level_owner ON skills(level, owner_id);

ALTER TABLE skills ENABLE ROW LEVEL SECURITY;

-- Service skills: NO policies for authenticated users.
-- RLS is enabled but no policy = all rows blocked.
-- Service skills are only accessible via service_role in Edge Functions.
-- Admin access via app.admin_email setting (set separately via SQL).

CREATE POLICY "skills_service_admin" ON skills
  FOR ALL TO authenticated
  USING (
    level = 'service' AND
    (SELECT email FROM auth.users WHERE id = auth.uid()) =
      current_setting('app.admin_email', true)
  )
  WITH CHECK (
    level = 'service' AND
    (SELECT email FROM auth.users WHERE id = auth.uid()) =
      current_setting('app.admin_email', true)
  );

-- Org skills: any org member can CRUD
CREATE POLICY "skills_org_select" ON skills
  FOR SELECT TO authenticated
  USING (
    level = 'org' AND
    EXISTS (SELECT 1 FROM org_members WHERE org_id = owner_id AND user_id = auth.uid())
  );

CREATE POLICY "skills_org_insert" ON skills
  FOR INSERT TO authenticated
  WITH CHECK (
    level = 'org' AND
    EXISTS (SELECT 1 FROM org_members WHERE org_id = owner_id AND user_id = auth.uid())
  );

CREATE POLICY "skills_org_update" ON skills
  FOR UPDATE TO authenticated
  USING (
    level = 'org' AND
    EXISTS (SELECT 1 FROM org_members WHERE org_id = owner_id AND user_id = auth.uid())
  );

CREATE POLICY "skills_org_delete" ON skills
  FOR DELETE TO authenticated
  USING (
    level = 'org' AND
    EXISTS (SELECT 1 FROM org_members WHERE org_id = owner_id AND user_id = auth.uid())
  );

-- Project skills: any project member can CRUD
CREATE POLICY "skills_project_select" ON skills
  FOR SELECT TO authenticated
  USING (
    level = 'project' AND
    EXISTS (SELECT 1 FROM project_members WHERE project_id = owner_id AND user_id = auth.uid())
  );

CREATE POLICY "skills_project_insert" ON skills
  FOR INSERT TO authenticated
  WITH CHECK (
    level = 'project' AND
    EXISTS (SELECT 1 FROM project_members WHERE project_id = owner_id AND user_id = auth.uid())
  );

CREATE POLICY "skills_project_update" ON skills
  FOR UPDATE TO authenticated
  USING (
    level = 'project' AND
    EXISTS (SELECT 1 FROM project_members WHERE project_id = owner_id AND user_id = auth.uid())
  );

CREATE POLICY "skills_project_delete" ON skills
  FOR DELETE TO authenticated
  USING (
    level = 'project' AND
    EXISTS (SELECT 1 FROM project_members WHERE project_id = owner_id AND user_id = auth.uid())
  );

-- Presentation skills: members of the presentation's project can CRUD
CREATE POLICY "skills_presentation_select" ON skills
  FOR SELECT TO authenticated
  USING (
    level = 'presentation' AND
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN presentations p ON p.project_id = pm.project_id
      WHERE p.id = owner_id AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY "skills_presentation_insert" ON skills
  FOR INSERT TO authenticated
  WITH CHECK (
    level = 'presentation' AND
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN presentations p ON p.project_id = pm.project_id
      WHERE p.id = owner_id AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY "skills_presentation_update" ON skills
  FOR UPDATE TO authenticated
  USING (
    level = 'presentation' AND
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN presentations p ON p.project_id = pm.project_id
      WHERE p.id = owner_id AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY "skills_presentation_delete" ON skills
  FOR DELETE TO authenticated
  USING (
    level = 'presentation' AND
    EXISTS (
      SELECT 1 FROM project_members pm
      JOIN presentations p ON p.project_id = pm.project_id
      WHERE p.id = owner_id AND pm.user_id = auth.uid()
    )
  );
