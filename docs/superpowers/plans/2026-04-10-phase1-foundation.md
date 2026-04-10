# Phase 1 — Foundation (Data Model + Routing) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the multi-tenant data model in Supabase and restructure React routing from a single-tenant auth gate into a full SaaS URL hierarchy — landing, auth page, org dashboard, project view, and viewer.

**Architecture:** Phase 1 of the Dashboard & Multi-Tenant Architecture Design spec (`docs/superpowers/specs/2026-04-10-dashboard-architecture-design.md`). New Supabase tables (organizations, projects, org_members, project_members, project_auth_settings, invitations) land via two migrations. The existing Hily deck data is seeded into the new org/project structure. React Router routes are restructured from two flat routes into a full public/protected hierarchy. `DeckList` is moved inside `ProjectView` at `/app/:orgSlug/:projectSlug`. Auth switches from `@appflame.com` domain restriction to open Google OAuth.

**Tech Stack:** React 18 + React Router v6 + Vite + Supabase (Auth + PostgreSQL + RLS)

---

## File Map

| File | Created / Modified | Responsibility |
|------|--------------------|----------------|
| `supabase/migrations/005_multi_tenant_schema.sql` | Create | New tables + helper functions + RLS policies |
| `supabase/migrations/006_seed_appflame_org.sql` | Create | Seed org/project, migrate users, assign decks |
| `src/context/AuthContext.jsx` | Create | Single source of truth for auth state |
| `src/pages/LandingPage.jsx` | Create | `/` stub — "Get started" → /login |
| `src/pages/AuthPage.jsx` | Create | `/login` — Google OAuth, no domain restriction |
| `src/pages/AppRedirect.jsx` | Create | `/app` — query first org, redirect |
| `src/layouts/AppShell.jsx` | Create | Top navbar: logo + org name + avatar + logout |
| `src/layouts/OrgLayout.jsx` | Create | Left sidebar: project list |
| `src/pages/OrgDashboard.jsx` | Create | `/app/:orgSlug` — project card grid |
| `src/pages/ProjectView.jsx` | Create | `/app/:orgSlug/:projectSlug` — DeckList wrapper |
| `src/App.jsx` | Rewrite | New route tree, AuthContextProvider, protected-route wrapper |
| `src/components/ViewerPage.jsx` | Modify | Read `user` from AuthContext instead of prop |
| `src/components/DeckList.jsx` | Modify | `navigate('/viewer/…')` → `navigate('/p/…')` + accept `projectId` prop for future |

---

## Task 1: Migration 005 — Multi-tenant schema

**Files:**
- Create: `supabase/migrations/005_multi_tenant_schema.sql`

- [ ] **Step 1: Write the migration**

```sql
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
```

- [ ] **Step 2: Apply in Supabase Dashboard**

Open Supabase Dashboard → SQL Editor → paste the file content → Run.
Expected: "Success. No rows returned."

If you see "already exists" errors for any table, the migration is partially applied — check each statement individually.

- [ ] **Step 3: Verify tables exist**

In Supabase Dashboard → Table Editor, confirm these tables are visible:
`organizations`, `projects`, `org_members`, `project_members`, `project_auth_settings`, `invitations`

Also verify `decks` now has a `project_id` column (Table Editor → decks → columns).

- [ ] **Step 4: Commit**

```bash
cd "/Users/loziankom/DesignTeam Dropbox/Product Design Team/UI/Prototypes/Web/Hily Presentation"
git add supabase/migrations/005_multi_tenant_schema.sql
git commit -m "feat: migration 005 — multi-tenant org/project schema + RLS"
```

---

## Task 2: Migration 006 — Seed Appflame org and Hily project

**Files:**
- Create: `supabase/migrations/006_seed_appflame_org.sql`

- [ ] **Step 1: Write the migration**

```sql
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
  v_org_id  UUID := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_proj_id UUID := 'bbbbbbbb-0000-0000-0000-000000000001';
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
  -- ============================================================
  INSERT INTO organizations (id, slug, name, plan, owner_id)
  VALUES (
    v_org_id,
    'appflame',
    'Appflame',
    'pro',
    v_owner_id
  )
  ON CONFLICT (id) DO NOTHING;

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
  --    admin → org admin, others → org member
  -- ============================================================
  INSERT INTO org_members (org_id, user_id, role, joined_at)
  SELECT
    v_org_id,
    id,
    CASE WHEN role = 'admin' THEN 'admin' ELSE 'member' END,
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
```

- [ ] **Step 2: Apply in Supabase Dashboard**

Open Supabase Dashboard → SQL Editor → paste → Run.
Expected: "Success. No rows returned."

- [ ] **Step 3: Verify data**

Run in SQL Editor:
```sql
SELECT slug, name, plan FROM organizations;
SELECT slug, name, org_id FROM projects;
SELECT COUNT(*) AS member_count FROM org_members;
SELECT COUNT(*) AS deck_count FROM decks WHERE project_id IS NOT NULL;
```

Expected:
- 1 org row: `appflame`
- 1 project row: `hily`
- member_count = number of rows in `presentation_users`
- deck_count ≥ 1 (the seeded product-demo-q2-2026 deck)

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/006_seed_appflame_org.sql
git commit -m "feat: migration 006 — seed Appflame org, Hily project, migrate users and decks"
```

---

## Task 3: AuthContext

**Files:**
- Create: `src/context/AuthContext.jsx`

- [ ] **Step 1: Create the context**

```jsx
// src/context/AuthContext.jsx
import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthContextProvider({ children }) {
  const [user, setUser]       = useState(undefined); // undefined = loading
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = () => supabase.auth.signOut();

  return (
    <AuthContext.Provider value={{ user, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthContextProvider');
  return ctx;
}
```

- [ ] **Step 2: Verify file saved, no syntax errors**

```bash
node --input-type=module <<'EOF'
import { readFileSync } from 'fs';
const src = readFileSync('src/context/AuthContext.jsx', 'utf8');
console.log('Lines:', src.split('\n').length, '— OK');
EOF
```

Expected: `Lines: 32 — OK` (approximate)

- [ ] **Step 3: Commit**

```bash
git add src/context/AuthContext.jsx
git commit -m "feat: AuthContext — centralize auth state with user/loading/signOut"
```

---

## Task 4: LandingPage stub

**Files:**
- Create: `src/pages/LandingPage.jsx`

- [ ] **Step 1: Create the page**

```jsx
// src/pages/LandingPage.jsx
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEffect } from 'react';
import { t } from '../tokens';

export default function LandingPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  // Already logged in → go straight to app
  useEffect(() => {
    if (!loading && user) navigate('/app', { replace: true });
  }, [user, loading, navigate]);

  return (
    <div style={{
      minHeight: '100dvh',
      background: t.bg,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 32,
      fontFamily: t.font,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <img src="/logo.png" alt="Hily" style={{ height: 36 }} />
        <p style={{ fontSize: 15, color: t.textMuted, margin: 0 }}>
          Beautiful product presentations for your team.
        </p>
      </div>

      <GetStartedButton onClick={() => navigate('/login')} />
    </div>
  );
}

function GetStartedButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '10px 28px',
        background: t.accent,
        color: '#000',
        border: 'none',
        borderRadius: t.r.lg,
        fontSize: 14,
        fontWeight: 600,
        fontFamily: t.font,
        cursor: 'pointer',
      }}
    >
      Get started
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/LandingPage.jsx
git commit -m "feat: LandingPage stub — logo, tagline, Get started → /login"
```

---

## Task 5: AuthPage

**Files:**
- Create: `src/pages/AuthPage.jsx`

- [ ] **Step 1: Create the page**

```jsx
// src/pages/AuthPage.jsx
// Replaces the AuthGate component from App.jsx.
// Google OAuth only — no @appflame.com domain restriction.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [signingIn, setSigningIn] = useState(false);
  const [visible, setVisible] = useState(false);

  // Already logged in → go to app
  useEffect(() => {
    if (!loading && user) navigate('/app', { replace: true });
  }, [user, loading, navigate]);

  useEffect(() => {
    const id = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(id);
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/app' },
    });
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: t.font,
    }}>
      <div style={{
        width: 340,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 28,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(12px)',
        transition: 'opacity 500ms cubic-bezier(0.32,0.72,0,1), transform 500ms cubic-bezier(0.32,0.72,0,1)',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <img src="/logo.png" alt="Hily" style={{ height: 32 }} />
          <span style={{ fontSize: 11, color: t.textMuted, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>
            Presentations
          </span>
        </div>

        <div style={{ width: '100%', height: 1, background: t.border }} />

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <GoogleButton loading={signingIn} onClick={handleSignIn} />
          <p style={{ fontSize: 11, color: t.textMuted, textAlign: 'center', lineHeight: 1.5, margin: 0 }}>
            Sign in to access your workspace.
          </p>
        </div>
      </div>
    </div>
  );
}

function GoogleButton({ loading, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={loading}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', padding: '10px 16px',
        background: hov ? '#f0f0f0' : '#ffffff',
        color: '#111',
        border: 'none',
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: loading ? 'default' : 'pointer',
        opacity: loading ? 0.55 : 1,
        transform: pressed ? 'scale(0.98) translateY(1px)' : 'scale(1)',
        transition: t.trans,
        boxShadow: hov ? '0 4px 16px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.2)',
      }}
    >
      {!loading && (
        <svg width="15" height="15" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
      )}
      {loading ? 'Redirecting…' : 'Sign in with Google'}
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/AuthPage.jsx
git commit -m "feat: AuthPage — Google OAuth without domain restriction"
```

---

## Task 6: AppRedirect

**Files:**
- Create: `src/pages/AppRedirect.jsx`

- [ ] **Step 1: Create the component**

```jsx
// src/pages/AppRedirect.jsx
// Handles /app — queries the user's first org and redirects there.
// If no org found, shows a minimal "no workspace" message
// (full onboarding is Phase 2).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function AppRedirect() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const [noOrg, setNoOrg] = useState(false);

  useEffect(() => {
    if (!user) return;

    supabase
      .from('org_members')
      .select('org_id, organizations(slug)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true })
      .limit(1)
      .single()
      .then(({ data, error }) => {
        if (data?.organizations?.slug) {
          navigate(`/app/${data.organizations.slug}`, { replace: true });
        } else {
          setNoOrg(true);
        }
      });
  }, [user, navigate]);

  if (noOrg) {
    return (
      <div style={{
        minHeight: '100dvh', background: t.bg, display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        fontFamily: t.font, color: t.textMuted, fontSize: 14,
      }}>
        No workspace found. Contact your admin for an invite.
      </div>
    );
  }

  // Loading spinner while querying
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
        animation: 'spin 0.7s linear infinite',
      }} />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/AppRedirect.jsx
git commit -m "feat: AppRedirect — /app route queries first org and redirects"
```

---

## Task 7: AppShell and OrgLayout

**Files:**
- Create: `src/layouts/AppShell.jsx`
- Create: `src/layouts/OrgLayout.jsx`

- [ ] **Step 1: Create AppShell**

```jsx
// src/layouts/AppShell.jsx
// Top navbar for all /app/* routes.
// Renders <Outlet /> for child routes below the nav.
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function AppShell() {
  const { user, signOut } = useAuth();
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const [orgName, setOrgName] = useState('');

  useEffect(() => {
    if (!orgSlug) return;
    supabase
      .from('organizations')
      .select('name')
      .eq('slug', orgSlug)
      .single()
      .then(({ data }) => { if (data) setOrgName(data.name); });
  }, [orgSlug]);

  const name = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const initial = (name[0] || '?').toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: t.bg }}>
      {/* Navbar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px',
        height: 52,
        background: t.bg,
        borderBottom: `1px solid ${t.border}`,
        flexShrink: 0,
      }}>
        {/* Left: logo + org name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src="/logo.png" alt="Hily" style={{ height: 22, cursor: 'pointer' }}
            onClick={() => navigate(orgSlug ? `/app/${orgSlug}` : '/app')} />
          {orgName && (
            <>
              <span style={{ fontSize: 13, color: t.border }}>/</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: t.textSub }}>{orgName}</span>
            </>
          )}
        </div>

        {/* Right: avatar + sign out */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 28, height: 28, borderRadius: '50%',
            background: t.accent + '33',
            border: `1.5px solid ${t.accent}66`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 11, fontWeight: 700, color: t.accent, fontFamily: t.font,
            overflow: 'hidden',
          }}>
            {user?.user_metadata?.avatar_url
              ? <img src={user.user_metadata.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
              : initial}
          </div>
          <SignOutBtn onClick={handleSignOut} />
        </div>
      </header>

      {/* Page content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <Outlet />
      </div>
    </div>
  );
}

function SignOutBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '4px 12px',
        background: hov ? t.surface2 : 'transparent',
        color: hov ? t.textSub : t.textMuted,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.md,
        cursor: 'pointer', fontSize: 12, fontFamily: t.font, transition: t.trans,
      }}
    >
      Sign out
    </button>
  );
}
```

- [ ] **Step 2: Create OrgLayout**

```jsx
// src/layouts/OrgLayout.jsx
// Left sidebar (project list) + main content area (Outlet).
// Used for /app/:orgSlug/* routes.
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgLayout() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    if (!orgSlug || !user) return;
    supabase
      .from('projects')
      .select('id, slug, name, organizations!inner(slug)')
      .eq('organizations.slug', orgSlug)
      .order('created_at', { ascending: true })
      .then(({ data }) => { if (data) setProjects(data); });
  }, [orgSlug, user]);

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Sidebar */}
      <aside style={{
        width: 220,
        flexShrink: 0,
        background: t.bg,
        borderRight: `1px solid ${t.border}`,
        display: 'flex',
        flexDirection: 'column',
        padding: '16px 0',
        overflowY: 'auto',
      }}>
        <div style={{ padding: '0 12px 8px', fontSize: 10, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Projects
        </div>

        {projects.map(p => (
          <SidebarItem
            key={p.id}
            label={p.name}
            active={p.slug === projectSlug}
            onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
          />
        ))}
      </aside>

      {/* Main */}
      <main style={{ flex: 1, overflow: 'auto' }}>
        <Outlet />
      </main>
    </div>
  );
}

function SidebarItem({ label, active, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center',
        width: '100%', padding: '7px 12px',
        background: active ? t.surface2 : hov ? t.surface1 : 'transparent',
        border: 'none',
        borderLeft: `2px solid ${active ? t.accent : 'transparent'}`,
        color: active ? t.text : t.textSub,
        fontSize: 13, fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: t.trans,
      }}
    >
      {label}
    </button>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/layouts/AppShell.jsx src/layouts/OrgLayout.jsx
git commit -m "feat: AppShell navbar + OrgLayout sidebar"
```

---

## Task 8: OrgDashboard

**Files:**
- Create: `src/pages/OrgDashboard.jsx`

- [ ] **Step 1: Create the page**

```jsx
// src/pages/OrgDashboard.jsx
// /app/:orgSlug — grid of project cards for this org.
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgDashboard() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgSlug || !user) return;
    setLoading(true);
    supabase
      .from('projects')
      .select('id, slug, name, description, created_at, organizations!inner(slug, name)')
      .eq('organizations.slug', orgSlug)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (data) setProjects(data);
        setLoading(false);
      });
  }, [orgSlug, user]);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>
          Projects
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
          Your workspace
        </h1>
      </div>

      {loading ? (
        <ProjectSkeletonGrid />
      ) : projects.length === 0 ? (
        <div style={{ color: t.textMuted, fontSize: 14 }}>No projects yet.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
          {projects.map((p, i) => (
            <ProjectCard
              key={p.id}
              project={p}
              delay={i * 60}
              onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectCard({ project, delay, onClick }) {
  const [hov, setHov] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setRevealed(true), delay);
    return () => clearTimeout(id);
  }, [delay]);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        textAlign: 'left', padding: '20px', minHeight: 130,
        background: hov ? t.surface2 : t.surface1,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font,
        opacity: revealed ? 1 : 0,
        transform: `translateY(${revealed ? 0 : 10}px)`,
        transition: `opacity 500ms ${t.ease}, transform 500ms ${t.ease}, background 200ms ${t.ease}`,
      }}
    >
      <h3 style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: 0 }}>
        {project.name}
      </h3>
      {project.description && (
        <p style={{ fontSize: 12, color: t.textSub, margin: '8px 0 0', lineHeight: 1.5 }}>
          {project.description}
        </p>
      )}
      <p style={{ fontSize: 11, color: t.textMuted, margin: '12px 0 0' }}>
        {new Date(project.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
      </p>
    </button>
  );
}

function ProjectSkeletonGrid() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
      <style>{`@keyframes shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(200%)} }`}</style>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'], padding: 20, minHeight: 130,
          display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden',
        }}>
          {['60%', '90%', '40%'].map((w, j) => (
            <div key={j} style={{
              width: w, height: j === 0 ? 15 : 12,
              borderRadius: t.r.sm, background: t.surface3,
              position: 'relative', overflow: 'hidden',
              marginTop: j === 2 ? 'auto' : 0,
            }}>
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
                animation: `shimmer 1.8s ${j * 0.15}s ease-in-out infinite`,
              }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/OrgDashboard.jsx
git commit -m "feat: OrgDashboard — project grid at /app/:orgSlug"
```

---

## Task 9: ProjectView

**Files:**
- Create: `src/pages/ProjectView.jsx`

- [ ] **Step 1: Create the page**

```jsx
// src/pages/ProjectView.jsx
// /app/:orgSlug/:projectSlug — loads project data then renders DeckList.
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import DeckList from '../components/DeckList';

export default function ProjectView() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgSlug || !projectSlug || !user) return;
    supabase
      .from('projects')
      .select('id, slug, name, organizations!inner(slug)')
      .eq('organizations.slug', orgSlug)
      .eq('slug', projectSlug)
      .single()
      .then(({ data }) => {
        setProject(data ?? null);
        setLoading(false);
      });
  }, [orgSlug, projectSlug, user]);

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
          animation: 'spin 0.7s linear infinite',
        }} />
      </div>
    );
  }

  if (!project) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.textMuted, fontSize: 14, fontFamily: t.font }}>
        Project not found.
      </div>
    );
  }

  return <DeckList user={user} projectId={project.id} />;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/ProjectView.jsx
git commit -m "feat: ProjectView — /app/:orgSlug/:projectSlug wraps DeckList"
```

---

## Task 10: App.jsx rewrite — new routing structure

**Files:**
- Modify: `src/App.jsx`

- [ ] **Step 1: Rewrite App.jsx**

Replace the entire contents of `src/App.jsx` with:

```jsx
// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate, useParams, Outlet } from 'react-router-dom';
import { AuthContextProvider, useAuth } from './context/AuthContext';
import { t } from './tokens';

// Pages & layouts
import LandingPage   from './pages/LandingPage';
import AuthPage      from './pages/AuthPage';
import AppRedirect   from './pages/AppRedirect';
import AppShell      from './layouts/AppShell';
import OrgLayout     from './layouts/OrgLayout';
import OrgDashboard  from './pages/OrgDashboard';
import ProjectView   from './pages/ProjectView';
import ViewerPage    from './components/ViewerPage';

// Redirects /viewer/:slug → /p/:slug for backward compatibility
function ViewerRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/p/${slug}`} replace />;
}

// Gate for /app/* — redirects to /login if not authenticated
function AppRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
          animation: 'spin 0.7s linear infinite',
        }} />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return <Outlet />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthContextProvider>
        <Routes>
          {/* Public */}
          <Route path="/"             element={<LandingPage />} />
          <Route path="/login"        element={<AuthPage />} />
          <Route path="/p/:slug"      element={<ViewerPage />} />
          <Route path="/viewer/:slug" element={<ViewerRedirect />} />

          {/* Protected /app/* */}
          <Route element={<AppRoute />}>
            <Route path="/app" element={<AppRedirect />} />
            <Route element={<AppShell />}>
              <Route path="/app/:orgSlug" element={<OrgLayout />}>
                <Route index           element={<OrgDashboard />} />
                <Route path=":projectSlug" element={<ProjectView />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthContextProvider>
    </BrowserRouter>
  );
}
```

- [ ] **Step 2: Stage and verify**

```bash
# Check that the old App.jsx is replaced and new imports resolve
git diff src/App.jsx
```

Verify the diff removes the old `AuthGate` function and adds the new route structure.

- [ ] **Step 3: Commit**

```bash
git add src/App.jsx
git commit -m "feat: App.jsx — new route tree with AuthContextProvider and protected /app/* routes"
```

---

## Task 11: Update DeckList and ViewerPage

**Files:**
- Modify: `src/components/DeckList.jsx`
- Modify: `src/components/ViewerPage.jsx`

- [ ] **Step 1: Update DeckList — navigation paths**

In `src/components/DeckList.jsx`, find all three `navigate('/viewer/${…}')` calls and change them to `navigate('/p/${…}')`.

Line 217: `onClick={() => navigate(`/viewer/${featured.slug}`)}`
→ `onClick={() => navigate(`/p/${featured.slug}`)}`

Line 218: `onClick={() => navigate(`/viewer/${rest[0].slug}`)}`
→ `onClick={() => navigate(`/p/${rest[0].slug}`)}`

Line 224: `onClick={() => navigate(`/viewer/${deck.slug}`)}`
→ `onClick={() => navigate(`/p/${deck.slug}`)}`

Also update the function signature to accept `projectId` (for future use — no behavior change yet):

Line 136: `export default function DeckList({ user }) {`
→ `export default function DeckList({ user, projectId }) {`

- [ ] **Step 2: Apply DeckList edits**

```jsx
// In BentoGrid (line ~217-224), change all three navigate calls:
<DeckCard deck={featured} featured delay={0} onClick={() => navigate(`/p/${featured.slug}`)} />
{rest[0] && <DeckCard deck={rest[0]} delay={80} onClick={() => navigate(`/p/${rest[0].slug}`)} />}
// ...
<DeckCard key={deck.slug} deck={deck} delay={(i + 2) * 70} onClick={() => navigate(`/p/${deck.slug}`)} />
```

- [ ] **Step 3: Update ViewerPage — read user from AuthContext**

Replace the entire contents of `src/components/ViewerPage.jsx` with:

```jsx
// src/components/ViewerPage.jsx
import { useParams } from 'react-router-dom';
import { LiveMap } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import { useAuth } from '../context/AuthContext';
import Viewer from './Viewer';

export default function ViewerPage() {
  const { slug } = useParams();
  const { user }  = useAuth();

  // Viewer is public — user may be null for unauthenticated viewers
  const name   = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Anonymous';
  const avatar = user?.user_metadata?.avatar_url || '';
  const userId = user?.id || '';

  return (
    <RoomProvider
      id={`deck-${slug}-v2`}
      initialPresence={{
        cursor: null,
        name,
        avatar,
        role: '',
        userId,
        currentStroke: null,
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: null,
        presenterConnectionId: null,
        joined: new LiveMap([]),
        slideOrder: null,
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/components/DeckList.jsx src/components/ViewerPage.jsx
git commit -m "feat: DeckList navigates to /p/slug; ViewerPage reads user from AuthContext"
```

---

## Task 12: Manual verification

- [ ] **Step 1: Start dev server**

```bash
npm run dev
```

Expected: `VITE ready on http://localhost:5173` (or similar port), no compile errors.

- [ ] **Step 2: Verify public routes**

Open browser:
- `http://localhost:5173/` → LandingPage (logo + "Get started" button)
- `http://localhost:5173/login` → AuthPage (Google sign-in button)
- `http://localhost:5173/viewer/product-demo-q2-2026` → redirects to `/p/product-demo-q2-2026`
- `http://localhost:5173/p/product-demo-q2-2026` → Viewer loads the deck

- [ ] **Step 3: Verify auth gate**

Open `http://localhost:5173/app` without being logged in → redirects to `/login`.

- [ ] **Step 4: Sign in and verify app routes**

Click "Sign in with Google" → complete OAuth → lands on `/app`.
Expected: `AppRedirect` queries org_members → redirects to `/app/appflame`.
`/app/appflame` → `AppShell` navbar visible + `OrgLayout` sidebar with "Hily" project + `OrgDashboard` shows the Hily project card.
Click the Hily card → `/app/appflame/hily` → `ProjectView` renders the DeckList.
Click a deck card → navigates to `/p/product-demo-q2-2026` → Viewer loads.

- [ ] **Step 5: Commit if anything was adjusted during verification**

```bash
git add -p   # stage only the fixes
git commit -m "fix: post-verification adjustments"
```

---

## Self-review against spec

Spec section → task coverage:

| Spec requirement | Covered by |
|-----------------|-----------|
| `/` LandingPage stub | Task 4 |
| `/login` AuthPage (Google, no domain restriction) | Task 5 |
| `/p/:slug` ViewerPage (was `/viewer/:slug`) | Task 10, 11 |
| `/viewer/:slug` backward-compat redirect | Task 10 |
| `/app` → first org redirect | Task 6 |
| `/app/:orgSlug` OrgDashboard | Task 8 |
| `/app/:orgSlug/:projectSlug` ProjectView + DeckList | Task 9 |
| AppShell (navbar) | Task 7 |
| OrgLayout (project sidebar) | Task 7 |
| organizations table + RLS | Task 1 |
| projects table + RLS | Task 1 |
| org_members + project_members + RLS | Task 1 |
| project_auth_settings + invitations tables | Task 1 |
| decks.project_id column | Task 1 |
| Seed Appflame org + Hily project | Task 2 |
| Migrate presentation_users → org/project members | Task 2 |
| Update all decks.project_id | Task 2 |
| AuthContext (centralized auth state) | Task 3 |
| App.jsx routing refactor | Task 10 |
| Remove @appflame.com hardcode | Task 5, 10 |
