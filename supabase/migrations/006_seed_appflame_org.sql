-- 006_seed_appflame_org.sql
-- Seeds:
--   1. Appflame organization (fixed UUID for idempotency)
--   2. Hily project under Appflame
--   3. Migrates all existing presentation_users → org_members + project_members
--   4. Sets project_id on all existing decks
--
-- Safe to re-run — all inserts use ON CONFLICT DO NOTHING.

-- Fixed UUIDs (stable across re-runs)
DO $$
DECLARE
  v_org_id   UUID := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_proj_id  UUID := 'bbbbbbbb-0000-0000-0000-000000000001';
  v_owner_id UUID;
BEGIN

  -- ============================================================
  -- 1. Find an admin user to set as org owner
  --    (first admin in presentation_users, or NULL if table is empty)
  -- ============================================================
  SELECT id INTO v_owner_id
  FROM presentation_users
  WHERE role = 'admin'
  ORDER BY id
  LIMIT 1;

  -- ============================================================
  -- 2. Create organization
  --    Trigger trg_org_owner is disabled because auth.uid() returns NULL
  --    in service-role context; org_members are inserted explicitly in step 5.
  -- ============================================================
  BEGIN
    ALTER TABLE organizations DISABLE TRIGGER trg_org_owner;
    INSERT INTO organizations (id, slug, name, plan, owner_id)
    VALUES (
      v_org_id,
      'appflame',
      'Appflame',
      'pro',
      v_owner_id
    )
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE organizations ENABLE TRIGGER trg_org_owner;
  EXCEPTION WHEN OTHERS THEN
    ALTER TABLE organizations ENABLE TRIGGER trg_org_owner;
    RAISE;
  END;

  -- ============================================================
  -- 3. Create Hily project
  -- ============================================================
  INSERT INTO projects (id, slug, org_id, name, created_by)
  VALUES (
    v_proj_id,
    'hily',
    v_org_id,
    'Hily',
    v_owner_id
  )
  ON CONFLICT (id) DO NOTHING;

  -- ============================================================
  -- 4. Default auth settings for the project
  -- ============================================================
  INSERT INTO project_auth_settings (project_id, allow_google, allow_email)
  VALUES (v_proj_id, true, false)
  ON CONFLICT (project_id) DO NOTHING;

  -- ============================================================
  -- 5. Migrate all presentation_users → org_members
  --    admin → org owner, others → org member
  -- ============================================================
  INSERT INTO org_members (org_id, user_id, role, joined_at)
  SELECT
    v_org_id,
    id,
    CASE WHEN role = 'admin' THEN 'owner' ELSE 'member' END,
    now()
  FROM presentation_users
  ON CONFLICT (org_id, user_id) DO NOTHING;

  -- ============================================================
  -- 6. Migrate all presentation_users → project_members
  --    admin → project admin, copresenter → copresenter, others → viewer
  -- ============================================================
  INSERT INTO project_members (project_id, user_id, role, joined_at)
  SELECT
    v_proj_id,
    id,
    CASE
      WHEN role = 'admin'        THEN 'admin'
      WHEN role = 'copresenter'  THEN 'copresenter'
      ELSE 'viewer'
    END,
    now()
  FROM presentation_users
  ON CONFLICT (project_id, user_id) DO NOTHING;

  -- ============================================================
  -- 7. Assign all existing decks to the Hily project
  -- ============================================================
  UPDATE decks SET project_id = v_proj_id WHERE project_id IS NULL;

END $$;
