-- 005_multi_tenant_schema.sql
-- Multi-tenant org/project layer on top of the existing schema.
-- Run in Supabase Dashboard → SQL Editor (or via supabase db push).

-- ============================================================
-- ORGANIZATIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS organizations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  logo_url    TEXT,
  plan        TEXT NOT NULL DEFAULT 'free'
                CHECK (plan IN ('free','pro','enterprise')),
  plan_limits JSONB NOT NULL DEFAULT '{
    "max_projects": 1,
    "max_members": 5,
    "max_decks": 10
  }',
  owner_id    UUID REFERENCES presentation_users(id),
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- PROJECTS
-- ============================================================
CREATE TABLE IF NOT EXISTS projects (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        TEXT NOT NULL,
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  created_by  UUID REFERENCES presentation_users(id),
  created_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE(org_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_projects_org ON projects(org_id);

-- ============================================================
-- ORG MEMBERS
-- ============================================================
CREATE TABLE IF NOT EXISTS org_members (
  org_id    UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES presentation_users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL CHECK (role IN ('owner','admin','member')),
  joined_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user ON org_members(user_id);

-- ============================================================
-- PROJECT MEMBERS
-- ============================================================
CREATE TABLE IF NOT EXISTS project_members (
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES presentation_users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('viewer','copresenter','admin')),
  invited_by  UUID REFERENCES presentation_users(id),
  joined_at   TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id);

-- ============================================================
-- PROJECT AUTH SETTINGS
-- ============================================================
CREATE TABLE IF NOT EXISTS project_auth_settings (
  project_id                UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  allow_google              BOOLEAN NOT NULL DEFAULT true,
  allow_email               BOOLEAN NOT NULL DEFAULT false,
  domain_restriction        TEXT[],
  require_email_confirmation BOOLEAN NOT NULL DEFAULT true
);

-- ============================================================
-- INVITATIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS invitations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token       TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  email       TEXT NOT NULL,
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id  UUID REFERENCES projects(id) ON DELETE CASCADE,
  role        TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '7 days',
  created_by  UUID REFERENCES presentation_users(id),
  accepted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON invitations(email);

-- ============================================================
-- ADD project_id TO DECKS
-- ============================================================
ALTER TABLE decks ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id);

CREATE INDEX IF NOT EXISTS idx_decks_project ON decks(project_id);

-- ============================================================
-- ENABLE RLS
-- ============================================================
ALTER TABLE organizations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects            ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_members         ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members     ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_auth_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations         ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

-- Returns true if current user belongs to the given org
CREATE OR REPLACE FUNCTION is_org_member(org_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM org_members
    WHERE org_members.org_id = $1
      AND org_members.user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Returns true if current user is owner or admin of the given org
CREATE OR REPLACE FUNCTION is_org_admin(org_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM org_members
    WHERE org_members.org_id = $1
      AND org_members.user_id = auth.uid()
      AND org_members.role IN ('owner','admin')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Returns project role for current user (checks project_members first, then org admin fallback)
CREATE OR REPLACE FUNCTION get_project_role(p_project_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_org_id UUID;
  v_role   TEXT;
BEGIN
  SELECT org_id INTO v_org_id FROM projects WHERE id = p_project_id;
  IF is_org_admin(v_org_id) THEN RETURN 'admin'; END IF;
  SELECT role INTO v_role FROM project_members
  WHERE project_id = p_project_id AND user_id = auth.uid();
  RETURN v_role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ============================================================
-- RLS POLICIES — ORGANIZATIONS
-- ============================================================
CREATE POLICY "orgs_select" ON organizations
  FOR SELECT TO authenticated USING (is_org_member(id));

CREATE POLICY "orgs_insert" ON organizations
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

CREATE POLICY "orgs_update" ON organizations
  FOR UPDATE TO authenticated USING (is_org_admin(id));

-- ============================================================
-- RLS POLICIES — PROJECTS
-- ============================================================
CREATE POLICY "projects_select" ON projects
  FOR SELECT TO authenticated USING (is_org_member(org_id));

CREATE POLICY "projects_insert" ON projects
  FOR INSERT TO authenticated WITH CHECK (is_org_admin(org_id));

CREATE POLICY "projects_update" ON projects
  FOR UPDATE TO authenticated USING (
    is_org_admin(org_id) OR get_project_role(id) = 'admin'
  );

-- ============================================================
-- RLS POLICIES — ORG MEMBERS
-- ============================================================
CREATE POLICY "org_members_select" ON org_members
  FOR SELECT TO authenticated USING (is_org_member(org_id));

CREATE POLICY "org_members_insert" ON org_members
  FOR INSERT TO authenticated WITH CHECK (is_org_admin(org_id));

CREATE POLICY "org_members_update" ON org_members
  FOR UPDATE TO authenticated USING (is_org_admin(org_id));

CREATE POLICY "org_members_delete" ON org_members
  FOR DELETE TO authenticated USING (is_org_admin(org_id));

-- ============================================================
-- RLS POLICIES — PROJECT MEMBERS
-- ============================================================
CREATE POLICY "project_members_select" ON project_members
  FOR SELECT TO authenticated USING (
    is_org_member((SELECT org_id FROM projects WHERE id = project_id))
  );

CREATE POLICY "project_members_insert" ON project_members
  FOR INSERT TO authenticated WITH CHECK (
    is_org_admin((SELECT org_id FROM projects WHERE id = project_id))
    OR get_project_role(project_id) = 'admin'
  );

CREATE POLICY "project_members_delete" ON project_members
  FOR DELETE TO authenticated USING (
    is_org_admin((SELECT org_id FROM projects WHERE id = project_id))
    OR get_project_role(project_id) = 'admin'
  );

-- ============================================================
-- RLS POLICIES — PROJECT AUTH SETTINGS
-- ============================================================
CREATE POLICY "project_auth_select" ON project_auth_settings
  FOR SELECT TO authenticated USING (
    is_org_member((SELECT org_id FROM projects WHERE id = project_id))
  );

CREATE POLICY "project_auth_update" ON project_auth_settings
  FOR ALL TO authenticated USING (
    is_org_admin((SELECT org_id FROM projects WHERE id = project_id))
    OR get_project_role(project_id) = 'admin'
  );

-- ============================================================
-- RLS POLICIES — INVITATIONS
-- ============================================================
CREATE POLICY "invitations_select" ON invitations
  FOR SELECT TO authenticated USING (is_org_member(org_id));

CREATE POLICY "invitations_insert" ON invitations
  FOR INSERT TO authenticated WITH CHECK (
    is_org_admin(org_id) OR get_project_role(project_id) = 'admin'
  );

-- ============================================================
-- POST-DEPLOY FIXES (applied after initial migration)
-- ============================================================

-- Fix 1: Auto-insert org owner trigger
-- Without this, the creator has no org_members record after creating an org,
-- making is_org_admin() return false and blocking all subsequent admin operations.
CREATE OR REPLACE FUNCTION _insert_org_owner()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO org_members (org_id, user_id, role)
  VALUES (NEW.id, auth.uid(), 'owner');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_org_owner
  AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION _insert_org_owner();

-- Fix 2: NULL guard in invitations_insert policy
-- When project_id is NULL (org-level invitation), get_project_role(NULL) returns NULL
-- and the OR condition becomes fragile.
DROP POLICY IF EXISTS "invitations_insert" ON invitations;
CREATE POLICY "invitations_insert" ON invitations
  FOR INSERT TO authenticated WITH CHECK (
    is_org_admin(org_id)
    OR (project_id IS NOT NULL AND get_project_role(project_id) = 'admin')
  );

-- Fix 3: Add DELETE and UPDATE policies on invitations
-- Missing policies meant admins couldn't revoke or update invitations.
CREATE POLICY "invitations_delete" ON invitations
  FOR DELETE TO authenticated USING (
    is_org_admin(org_id)
  );

CREATE POLICY "invitations_update" ON invitations
  FOR UPDATE TO authenticated USING (
    is_org_admin(org_id)
  ) WITH CHECK (
    is_org_admin(org_id)
  );

-- Fix 4: Add WITH CHECK to orgs_update
-- Original policy was missing WITH CHECK, allowing privilege escalation on update.
DROP POLICY IF EXISTS "orgs_update" ON organizations;
CREATE POLICY "orgs_update" ON organizations
  FOR UPDATE TO authenticated
  USING (is_org_admin(id))
  WITH CHECK (is_org_admin(id));

-- Fix 5: Add CHECK constraint on invitations.role
ALTER TABLE invitations
  ADD CONSTRAINT invitations_role_check
  CHECK (role IN ('owner','admin','member','viewer','copresenter'));

-- Fix 6: Add missing indexes on invitations
CREATE INDEX IF NOT EXISTS idx_invitations_org     ON invitations(org_id);
CREATE INDEX IF NOT EXISTS idx_invitations_project ON invitations(project_id);
