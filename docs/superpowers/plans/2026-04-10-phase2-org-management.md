# Phase 2 — Org & Project Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add self-service onboarding, new-project creation, and org member management (table + invite flow + role editing) to the existing multi-tenant React app.

**Architecture:** Five tasks build on the Phase 1 foundation (organizations/projects/org_members/project_members/invitations tables are already migrated). No new Supabase migrations needed — all data ops use the existing schema via the Supabase JS client. No email sending in this phase — invitations surface a copyable link instead. Frontend only; RLS already enforces access.

**Tech Stack:** React 18 + React Router v6 + Vite + Supabase JS client + existing design tokens (`src/tokens.js`)

---

## Codebase snapshot

| File | Current state |
|------|---------------|
| `src/App.jsx` | Has routes for `/app`, `/app/:orgSlug`, `/app/:orgSlug/:projectSlug`. Missing `/app/new`, `/app/:orgSlug/members`, `/invite/:token`. |
| `src/pages/AppRedirect.jsx` | Queries first org → redirects. If no org found, shows static "Contact your admin" message instead of redirecting to `/app/new`. |
| `src/layouts/OrgLayout.jsx` | Left sidebar lists projects. No Members or Settings links. |
| `src/pages/OrgDashboard.jsx` | Shows project grid. No "+ New project" button. |
| `src/pages/ProjectView.jsx` | Wraps DeckList. No tabs. |
| `src/tokens.js` | Design tokens — `t.bg`, `t.surface1/2/3`, `t.border`, `t.accent`, `t.text`, `t.textSub`, `t.textMuted`, `t.font`, `t.r`, `t.trans`, `t.ease`. |

## File map

| File | Action | Responsibility |
|------|--------|----------------|
| `src/pages/OnboardingPage.jsx` | **Create** | 2-step wizard to create org + first project |
| `src/pages/OrgMembers.jsx` | **Create** | Member table + role editing + remove + invite modal |
| `src/pages/InvitePage.jsx` | **Create** | Accept an invitation by token |
| `src/pages/AppRedirect.jsx` | **Modify** | Redirect to `/app/new` when no org found (instead of showing static message) |
| `src/layouts/OrgLayout.jsx` | **Modify** | Add Members link below project list |
| `src/pages/OrgDashboard.jsx` | **Modify** | Add "+ New project" button that opens an inline modal |
| `src/App.jsx` | **Modify** | Add routes: `/app/new`, `/app/:orgSlug/members`, `/invite/:token` |

---

## Task 1: OnboardingPage — `/app/new`

**Files:**
- Create: `src/pages/OnboardingPage.jsx`

Two-step wizard. Step 1: org name → auto-slug preview. Step 2: first project name. On submit: INSERT organization, INSERT project, INSERT project_members(admin). The org trigger (`trg_org_owner`) auto-inserts the creator as org owner — no manual org_members insert needed.

- [ ] **Step 1: Create `src/pages/OnboardingPage.jsx`**

```jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [orgName, setOrgName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const orgSlug = toSlug(orgName);
  const projectSlug = toSlug(projectName);

  const handleCreate = async () => {
    if (!orgName.trim() || !projectName.trim()) return;
    setBusy(true);
    setError('');
    try {
      // 1. Create org (trigger auto-inserts creator as owner in org_members)
      const { data: org, error: orgErr } = await supabase
        .from('organizations')
        .insert({ slug: orgSlug, name: orgName.trim(), owner_id: user.id })
        .select('id, slug')
        .single();
      if (orgErr) throw orgErr;

      // 2. Create first project
      const { data: project, error: projErr } = await supabase
        .from('projects')
        .insert({ slug: projectSlug, org_id: org.id, name: projectName.trim(), created_by: user.id })
        .select('id, slug')
        .single();
      if (projErr) throw projErr;

      // 3. Add creator as project admin
      const { error: pmErr } = await supabase
        .from('project_members')
        .insert({ project_id: project.id, user_id: user.id, role: 'admin', invited_by: user.id });
      if (pmErr) throw pmErr;

      navigate(`/app/${org.slug}/${project.slug}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: '100dvh', background: t.bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: t.font,
    }}>
      <div style={{
        width: 400, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', gap: 28,
      }}>
        {/* Header */}
        <div>
          <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 6px' }}>
            Step {step} of 2
          </p>
          <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
            {step === 1 ? 'Name your workspace' : 'Name your first project'}
          </h2>
          <p style={{ fontSize: 13, color: t.textSub, margin: '8px 0 0' }}>
            {step === 1
              ? 'This is your organization — your team will see this name.'
              : 'Projects hold your decks and presentations.'}
          </p>
        </div>

        {/* Input */}
        {step === 1 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <OField
              label="Organization name"
              value={orgName}
              onChange={setOrgName}
              placeholder="Acme Inc."
              autoFocus
            />
            {orgName && (
              <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
                URL: alreddy.vercel.app/app/<strong style={{ color: t.textSub }}>{orgSlug || '…'}</strong>
              </p>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <OField
              label="Project name"
              value={projectName}
              onChange={setProjectName}
              placeholder="My first project"
              autoFocus
            />
            {projectName && (
              <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
                URL: …/<strong style={{ color: t.textSub }}>{projectSlug || '…'}</strong>
              </p>
            )}
          </div>
        )}

        {error && (
          <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {step === 2 && (
            <GhostBtn onClick={() => setStep(1)} disabled={busy}>Back</GhostBtn>
          )}
          {step === 1 ? (
            <PrimaryBtn
              onClick={() => setStep(2)}
              disabled={!orgSlug}
            >
              Next →
            </PrimaryBtn>
          ) : (
            <PrimaryBtn
              onClick={handleCreate}
              disabled={!projectSlug || busy}
            >
              {busy ? 'Creating…' : 'Create workspace'}
            </PrimaryBtn>
          )}
        </div>
      </div>
    </div>
  );
}

function OField({ label, value, onChange, placeholder, autoFocus }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>{label}</span>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        style={{
          background: t.surface2, border: `1px solid ${t.border}`,
          borderRadius: t.r.md, padding: '9px 12px',
          fontSize: 14, color: t.text, fontFamily: t.font,
          outline: 'none', width: '100%',
        }}
        onFocus={e => { e.target.style.borderColor = t.accent; }}
        onBlur={e => { e.target.style.borderColor = t.border; }}
      />
    </label>
  );
}

function PrimaryBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '9px 20px',
        background: disabled ? t.surface3 : hov ? '#d45830' : t.accent,
        color: disabled ? t.textMuted : '#000',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}

function GhostBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '9px 16px',
        background: hov ? t.surface2 : 'transparent',
        color: t.textSub,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/OnboardingPage.jsx
git commit -m "feat: add OnboardingPage — 2-step org+project creation wizard"
```

---

## Task 2: Routing — add `/app/new`, `/app/:orgSlug/members`, `/invite/:token`; fix AppRedirect

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/pages/AppRedirect.jsx`

- [ ] **Step 1: Update `src/App.jsx`**

Add three imports at the top (after existing imports) and three routes.

Add imports after the existing page imports:
```jsx
import OnboardingPage from './pages/OnboardingPage';
import OrgMembers    from './pages/OrgMembers';
import InvitePage    from './pages/InvitePage';
```

Replace the full `<Routes>` block with:
```jsx
<Routes>
  {/* Public */}
  <Route path="/"             element={<LandingPage />} />
  <Route path="/login"        element={<AuthPage />} />
  <Route path="/p/:slug"      element={<ViewerPage />} />
  <Route path="/viewer/:slug" element={<ViewerRedirect />} />
  <Route path="/invite/:token" element={<InvitePage />} />

  {/* Protected /app/* */}
  <Route element={<AppRoute />}>
    <Route path="/app"     element={<AppRedirect />} />
    <Route path="/app/new" element={<OnboardingPage />} />
    <Route element={<AppShell />}>
      <Route path="/app/:orgSlug" element={<OrgLayout />}>
        <Route index                element={<OrgDashboard />} />
        <Route path="members"       element={<OrgMembers />} />
        <Route path=":projectSlug"  element={<ProjectView />} />
      </Route>
    </Route>
  </Route>

  <Route path="*" element={<Navigate to="/" replace />} />
</Routes>
```

- [ ] **Step 2: Fix `src/pages/AppRedirect.jsx` — redirect to `/app/new` instead of showing dead-end message**

Replace the `setNoOrg(true)` call and the `noOrg` render with a direct navigate:

Full file replacement:
```jsx
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function AppRedirect() {
  const { user } = useAuth();
  const navigate  = useNavigate();

  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    supabase
      .from('org_members')
      .select('org_id, organizations(slug)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!isMounted) return;
        if (data?.organizations?.slug) {
          navigate(`/app/${data.organizations.slug}`, { replace: true });
        } else {
          navigate('/app/new', { replace: true });
        }
      });

    return () => { isMounted = false; };
  }, [user, navigate]);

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

- [ ] **Step 3: Commit**

```bash
git add src/App.jsx src/pages/AppRedirect.jsx
git commit -m "feat: add /app/new, /app/:orgSlug/members, /invite/:token routes; AppRedirect falls back to onboarding"
```

---

## Task 3: OrgLayout sidebar — add Members link

**Files:**
- Modify: `src/layouts/OrgLayout.jsx`

Add a "Members" link at the bottom of the sidebar, separated from the project list by a divider. Uses `useLocation` to detect active state.

- [ ] **Step 1: Update `src/layouts/OrgLayout.jsx`**

Full file replacement:
```jsx
import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgLayout() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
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

  const onMembers = location.pathname === `/app/${orgSlug}/members`;

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Sidebar */}
      <aside style={{
        width: 220, flexShrink: 0,
        background: t.bg, borderRight: `1px solid ${t.border}`,
        display: 'flex', flexDirection: 'column',
        padding: '16px 0', overflowY: 'auto',
      }}>
        <div style={{
          padding: '0 12px 8px',
          fontSize: 10, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.08em',
        }}>
          Projects
        </div>

        {projects.map(p => (
          <SidebarItem
            key={p.id}
            label={p.name}
            active={p.slug === projectSlug && !onMembers}
            onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
          />
        ))}

        {/* Divider + org-level links */}
        <div style={{ margin: '12px 12px', height: 1, background: t.border }} />
        <SidebarItem
          label="Members"
          active={onMembers}
          onClick={() => navigate(`/app/${orgSlug}/members`)}
          icon="👥"
        />
      </aside>

      {/* Main */}
      <main style={{ flex: 1, overflow: 'auto' }}>
        <Outlet />
      </main>
    </div>
  );
}

function SidebarItem({ label, active, onClick, icon }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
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
      {icon && <span style={{ fontSize: 12, opacity: 0.7 }}>{icon}</span>}
      {label}
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/layouts/OrgLayout.jsx
git commit -m "feat: add Members link to OrgLayout sidebar"
```

---

## Task 4: OrgDashboard — "+ New project" button

**Files:**
- Modify: `src/pages/OrgDashboard.jsx`

Add a "+ New project" button in the header. Clicking opens an inline modal. Modal: project name input → create project (with plan limit check) → navigate to it.

- [ ] **Step 1: Update `src/pages/OrgDashboard.jsx`**

Full file replacement:
```jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function OrgDashboard() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (!orgSlug || !user) return;
    setLoading(true);
    supabase
      .from('organizations')
      .select('id, slug, name, plan_limits')
      .eq('slug', orgSlug)
      .single()
      .then(({ data }) => {
        if (data) setOrg(data);
        return supabase
          .from('projects')
          .select('id, slug, name, description, created_at')
          .eq('org_id', data?.id)
          .order('created_at', { ascending: true });
      })
      .then(({ data }) => {
        if (data) setProjects(data);
        setLoading(false);
      });
  }, [orgSlug, user]);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font }}>
      {/* Header */}
      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8, margin: 0,
          }}>
            Projects
          </p>
          <h1 style={{
            fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em',
            color: t.text, margin: '6px 0 0',
          }}>
            Your workspace
          </h1>
        </div>
        <NewProjectBtn onClick={() => setShowModal(true)} />
      </div>

      {loading ? (
        <ProjectSkeletonGrid />
      ) : projects.length === 0 ? (
        <div style={{ color: t.textMuted, fontSize: 14 }}>No projects yet.</div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 12,
        }}>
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

      {showModal && org && (
        <NewProjectModal
          org={org}
          existingCount={projects.length}
          user={user}
          onClose={() => setShowModal(false)}
          onCreate={(newProject) => {
            setProjects(prev => [...prev, newProject]);
            setShowModal(false);
            navigate(`/app/${orgSlug}/${newProject.slug}`);
          }}
        />
      )}
    </div>
  );
}

function NewProjectBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 16px',
        background: hov ? '#d45830' : t.accent,
        color: '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer', transition: t.trans,
      }}
    >
      + New project
    </button>
  );
}

function NewProjectModal({ org, existingCount, user, onClose, onCreate }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const slug = toSlug(name);
  const limit = org.plan_limits?.max_projects ?? 1;
  const atLimit = existingCount >= limit;

  const handleCreate = async () => {
    if (!slug || busy || atLimit) return;
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase
      .from('projects')
      .insert({ slug, org_id: org.id, name: name.trim(), created_by: user.id })
      .select('id, slug, name, description, created_at')
      .single();
    if (err) { setError(err.message); setBusy(false); return; }
    await supabase.from('project_members').insert({ project_id: data.id, user_id: user.id, role: 'admin', invited_by: user.id });
    onCreate(data);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
        }}
      />
      {/* Modal */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 101, width: 380,
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '28px 24px 24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: t.text, margin: 0 }}>
          New project
        </h3>

        {atLimit ? (
          <p style={{ fontSize: 13, color: '#f56565', margin: 0 }}>
            Your plan allows {limit} project{limit !== 1 ? 's' : ''}. Upgrade to create more.
          </p>
        ) : (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Project name</span>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="My new project"
              autoFocus
              onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
              style={{
                background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '9px 12px',
                fontSize: 14, color: t.text, fontFamily: t.font, outline: 'none',
              }}
              onFocus={e => { e.target.style.borderColor = t.accent; }}
              onBlur={e => { e.target.style.borderColor = t.border; }}
            />
            {name && <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>slug: {slug}</p>}
          </label>
        )}

        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <ModalGhostBtn onClick={onClose}>Cancel</ModalGhostBtn>
          {!atLimit && (
            <ModalPrimaryBtn onClick={handleCreate} disabled={!slug || busy}>
              {busy ? 'Creating…' : 'Create'}
            </ModalPrimaryBtn>
          )}
        </div>
      </div>
    </>
  );
}

function ModalPrimaryBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 18px', background: disabled ? t.surface3 : hov ? '#d45830' : t.accent,
        color: disabled ? t.textMuted : '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer', transition: t.trans,
      }}>
      {children}
    </button>
  );
}

function ModalGhostBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 16px', background: hov ? t.surface2 : 'transparent',
        color: t.textSub, border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg, fontSize: 13, fontFamily: t.font,
        cursor: 'pointer', transition: t.trans,
      }}>
      {children}
    </button>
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
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
      gap: 12,
    }}>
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
git commit -m "feat: add New Project button + plan-limit-aware modal to OrgDashboard"
```

---

## Task 5: OrgMembers page

**Files:**
- Create: `src/pages/OrgMembers.jsx`

Shows all org members in a table. Columns: avatar, name, email, role (editable dropdown for admins), joined date, remove button. Header has a search input and an "Invite" button. Invite modal creates an invitation record and shows a copyable link.

The page queries:
1. `organizations` by slug → get `org.id` and `org.name`
2. `org_members` joined with `presentation_users` → get member list
3. `projects` for the org → populate invite project dropdown

The logged-in user's org role determines edit permissions (only org admin/owner can change roles or remove).

- [ ] **Step 1: Create `src/pages/OrgMembers.jsx`**

```jsx
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgMembers() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [myRole, setMyRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showInvite, setShowInvite] = useState(false);

  useEffect(() => {
    if (!orgSlug || !user) return;
    loadAll();
  }, [orgSlug, user]);

  async function loadAll() {
    setLoading(true);

    const { data: orgData } = await supabase
      .from('organizations')
      .select('id, name, slug')
      .eq('slug', orgSlug)
      .single();
    if (!orgData) { setLoading(false); return; }
    setOrg(orgData);

    const [{ data: memberData }, { data: projectData }] = await Promise.all([
      supabase
        .from('org_members')
        .select('user_id, role, joined_at, presentation_users!inner(full_name, email, avatar_url)')
        .eq('org_id', orgData.id)
        .order('joined_at', { ascending: true }),
      supabase
        .from('projects')
        .select('id, name, slug')
        .eq('org_id', orgData.id)
        .order('created_at', { ascending: true }),
    ]);

    if (memberData) {
      setMembers(memberData);
      const me = memberData.find(m => m.user_id === user.id);
      setMyRole(me?.role ?? null);
    }
    if (projectData) setProjects(projectData);
    setLoading(false);
  }

  const canEdit = myRole === 'owner' || myRole === 'admin';

  const filtered = members.filter(m => {
    const q = search.toLowerCase();
    if (!q) return true;
    const pu = m.presentation_users;
    return pu.email?.toLowerCase().includes(q) || pu.full_name?.toLowerCase().includes(q);
  });

  async function handleRoleChange(userId, newRole) {
    if (!canEdit) return;
    await supabase
      .from('org_members')
      .update({ role: newRole })
      .eq('org_id', org.id)
      .eq('user_id', userId);
    setMembers(prev => prev.map(m =>
      m.user_id === userId ? { ...m, role: newRole } : m
    ));
  }

  async function handleRemove(userId) {
    if (!canEdit) return;
    if (!confirm('Remove this member from the organization?')) return;
    await supabase
      .from('org_members')
      .delete()
      .eq('org_id', org.id)
      .eq('user_id', userId);
    setMembers(prev => prev.filter(m => m.user_id !== userId));
  }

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

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font }}>
      {/* Header */}
      <div style={{ marginBottom: 28, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
            Members
          </p>
          <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
            {org?.name}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <SearchInput value={search} onChange={setSearch} />
          {canEdit && (
            <InviteBtn onClick={() => setShowInvite(true)} />
          )}
        </div>
      </div>

      {/* Table */}
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], overflow: 'hidden',
      }}>
        {/* Table header */}
        <div style={{
          display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 40px',
          padding: '10px 20px',
          borderBottom: `1px solid ${t.border}`,
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.08em',
        }}>
          <span>Name</span>
          <span>Email</span>
          <span>Role</span>
          <span>Joined</span>
          <span />
        </div>

        {filtered.length === 0 && (
          <div style={{ padding: '28px 20px', color: t.textMuted, fontSize: 13 }}>
            No members found.
          </div>
        )}

        {filtered.map((m, i) => {
          const pu = m.presentation_users;
          const isSelf = m.user_id === user.id;
          const isOwner = m.role === 'owner';
          return (
            <div
              key={m.user_id}
              style={{
                display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 40px',
                padding: '12px 20px', alignItems: 'center',
                borderBottom: i < filtered.length - 1 ? `1px solid ${t.border}` : 'none',
              }}
            >
              {/* Avatar + name */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={pu.full_name} url={pu.avatar_url} />
                <span style={{ fontSize: 13, color: t.text, fontWeight: 500 }}>
                  {pu.full_name || '—'}{isSelf ? <span style={{ fontSize: 11, color: t.textMuted, marginLeft: 6 }}>(you)</span> : ''}
                </span>
              </div>

              {/* Email */}
              <span style={{ fontSize: 13, color: t.textSub }}>{pu.email}</span>

              {/* Role */}
              {canEdit && !isOwner && !isSelf ? (
                <RoleSelect value={m.role} onChange={r => handleRoleChange(m.user_id, r)} />
              ) : (
                <RoleBadge role={m.role} />
              )}

              {/* Joined */}
              <span style={{ fontSize: 12, color: t.textMuted }}>
                {new Date(m.joined_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>

              {/* Remove */}
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                {canEdit && !isSelf && !isOwner && (
                  <RemoveBtn onClick={() => handleRemove(m.user_id)} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Invite modal */}
      {showInvite && org && (
        <InviteModal
          org={org}
          projects={projects}
          user={user}
          onClose={() => setShowInvite(false)}
        />
      )}
    </div>
  );
}

function Avatar({ name, url }) {
  const initial = (name?.[0] || '?').toUpperCase();
  return (
    <div style={{
      width: 28, height: 28, borderRadius: '50%',
      background: t.accent + '33', border: `1.5px solid ${t.accent}66`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 11, fontWeight: 700, color: t.accent, overflow: 'hidden', flexShrink: 0,
    }}>
      {url
        ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
        : initial}
    </div>
  );
}

function RoleBadge({ role }) {
  const colors = {
    owner:       { bg: t.accent + '22', color: t.accent },
    admin:       { bg: '#5aa8f533', color: '#5aa8f5' },
    member:      { bg: t.surface3, color: t.textSub },
    copresenter: { bg: '#a8d94e22', color: '#a8d94e' },
    viewer:      { bg: t.surface3, color: t.textMuted },
  };
  const c = colors[role] ?? colors.member;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px',
      background: c.bg, color: c.color,
      borderRadius: t.r.sm, fontSize: 11, fontWeight: 600,
    }}>
      {role}
    </span>
  );
}

function RoleSelect({ value, onChange }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      style={{
        background: t.surface2, border: `1px solid ${t.border}`,
        borderRadius: t.r.sm, color: t.textSub,
        fontSize: 12, padding: '3px 6px',
        fontFamily: t.font, cursor: 'pointer',
      }}
    >
      <option value="admin">admin</option>
      <option value="member">member</option>
    </select>
  );
}

function RemoveBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      title="Remove from org"
      style={{
        width: 24, height: 24,
        background: hov ? '#f5656533' : 'transparent',
        border: 'none', borderRadius: t.r.sm,
        color: hov ? '#f56565' : t.textMuted,
        fontSize: 13, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: t.trans,
      }}
    >
      ×
    </button>
  );
}

function SearchInput({ value, onChange }) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder="Search members…"
      style={{
        background: t.surface2, border: `1px solid ${t.border}`,
        borderRadius: t.r.lg, padding: '7px 12px',
        fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
        width: 200,
      }}
      onFocus={e => { e.target.style.borderColor = t.accent; }}
      onBlur={e => { e.target.style.borderColor = t.border; }}
    />
  );
}

function InviteBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 16px',
        background: hov ? '#d45830' : t.accent,
        color: '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer', transition: t.trans,
      }}
    >
      + Invite
    </button>
  );
}

function InviteModal({ org, projects, user, onClose }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [projectId, setProjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const handleInvite = async () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError('');
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { error: err } = await supabase.from('invitations').insert({
      token,
      email: email.trim().toLowerCase(),
      org_id: org.id,
      project_id: projectId || null,
      role,
      expires_at: expiresAt,
      created_by: user.id,
    });
    if (err) { setError(err.message); setBusy(false); return; }
    setLink(`${window.location.origin}/invite/${token}`);
    setBusy(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.6)' }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 101, width: 420,
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '28px 24px 24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: t.text, margin: 0 }}>
          Invite to {org.name}
        </h3>

        {!link ? (
          <>
            <ModalField label="Email address">
              <input
                type="email" value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                autoFocus
                style={inputStyle}
                onFocus={e => { e.target.style.borderColor = t.accent; }}
                onBlur={e => { e.target.style.borderColor = t.border; }}
              />
            </ModalField>

            <ModalField label="Org role">
              <select value={role} onChange={e => setRole(e.target.value)} style={inputStyle}>
                <option value="admin">admin</option>
                <option value="member">member</option>
              </select>
            </ModalField>

            {projects.length > 0 && (
              <ModalField label="Also add to project (optional)">
                <select value={projectId} onChange={e => setProjectId(e.target.value)} style={inputStyle}>
                  <option value="">— none —</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </ModalField>
            )}

            {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <ModalGhostBtn onClick={onClose}>Cancel</ModalGhostBtn>
              <ModalPrimaryBtn onClick={handleInvite} disabled={!email.trim() || busy}>
                {busy ? 'Creating…' : 'Generate invite link'}
              </ModalPrimaryBtn>
            </div>
          </>
        ) : (
          <>
            <p style={{ fontSize: 13, color: t.textSub, margin: 0 }}>
              Share this link with <strong style={{ color: t.text }}>{email}</strong>. It expires in 7 days.
            </p>
            <div style={{
              background: t.surface2, border: `1px solid ${t.border}`,
              borderRadius: t.r.md, padding: '10px 12px',
              fontSize: 12, color: t.textSub, wordBreak: 'break-all',
            }}>
              {link}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <ModalGhostBtn onClick={onClose}>Close</ModalGhostBtn>
              <ModalPrimaryBtn onClick={handleCopy} disabled={false}>
                {copied ? 'Copied!' : 'Copy link'}
              </ModalPrimaryBtn>
            </div>
          </>
        )}
      </div>
    </>
  );
}

const inputStyle = {
  background: t.surface2, border: `1px solid ${t.border}`,
  borderRadius: t.r.md, padding: '9px 12px',
  fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none', width: '100%',
};

function ModalField({ label, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>{label}</span>
      {children}
    </label>
  );
}

function ModalPrimaryBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 18px', background: disabled ? t.surface3 : hov ? '#d45830' : t.accent,
        color: disabled ? t.textMuted : '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer', transition: t.trans,
      }}>
      {children}
    </button>
  );
}

function ModalGhostBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 16px', background: hov ? t.surface2 : 'transparent',
        color: t.textSub, border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg, fontSize: 13, fontFamily: t.font,
        cursor: 'pointer', transition: t.trans,
      }}>
      {children}
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/OrgMembers.jsx
git commit -m "feat: add OrgMembers page — member table, role editing, remove, invite modal"
```

---

## Task 6: InvitePage — `/invite/:token`

**Files:**
- Create: `src/pages/InvitePage.jsx`

Public route. Loads invitation by token. If not logged in → redirect to `/login?next=/invite/:token`. If logged in → show org/project info + "Accept invitation" button. On accept: upsert org_members, optionally upsert project_members, mark invitation accepted, redirect to `/app/:orgSlug`.

- [ ] **Step 1: Create `src/pages/InvitePage.jsx`**

```jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function InvitePage() {
  const { token } = useParams();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [inv, setInv] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | valid | expired | accepted | error
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate(`/login?next=/invite/${token}`, { replace: true });
      return;
    }
    supabase
      .from('invitations')
      .select('*, organizations!inner(id, slug, name), projects(id, slug, name)')
      .eq('token', token)
      .single()
      .then(({ data, error }) => {
        if (error || !data) { setStatus('error'); return; }
        if (data.accepted_at) { setStatus('accepted'); setInv(data); return; }
        if (new Date(data.expires_at) < new Date()) { setStatus('expired'); return; }
        setInv(data);
        setStatus('valid');
      });
  }, [token, user, authLoading, navigate]);

  const handleAccept = async () => {
    if (!inv || busy) return;
    setBusy(true);
    const orgId = inv.organizations.id;
    const orgSlug = inv.organizations.slug;

    // Determine org role (owner/admin/member) vs project role
    const orgRole = ['owner', 'admin', 'member'].includes(inv.role) ? inv.role : 'member';
    const projectRole = ['admin', 'copresenter', 'viewer'].includes(inv.role) ? inv.role : 'viewer';

    await supabase.from('org_members').upsert(
      { org_id: orgId, user_id: user.id, role: orgRole, joined_at: new Date().toISOString() },
      { onConflict: 'org_id,user_id' }
    );

    if (inv.project_id) {
      await supabase.from('project_members').upsert(
        { project_id: inv.project_id, user_id: user.id, role: projectRole, invited_by: inv.created_by, joined_at: new Date().toISOString() },
        { onConflict: 'project_id,user_id' }
      );
    }

    await supabase.from('invitations').update({ accepted_at: new Date().toISOString() }).eq('id', inv.id);

    navigate(`/app/${orgSlug}`, { replace: true });
  };

  return (
    <div style={{
      minHeight: '100dvh', background: t.bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: t.font,
    }}>
      <div style={{
        width: 380, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24,
      }}>
        <LogoMark size={24} />

        {status === 'loading' && (
          <>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <div style={{
              width: 18, height: 18, borderRadius: '50%',
              border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
              animation: 'spin 0.7s linear infinite',
            }} />
          </>
        )}

        {status === 'error' && (
          <StatusCard
            title="Invite not found"
            body="This invitation link is invalid or has already been used."
            action="Go home"
            onAction={() => navigate('/')}
          />
        )}

        {status === 'expired' && (
          <StatusCard
            title="Invite expired"
            body="This invitation link has expired. Ask your admin to send a new one."
            action="Go home"
            onAction={() => navigate('/')}
          />
        )}

        {status === 'accepted' && inv && (
          <StatusCard
            title="Already accepted"
            body={`You've already joined ${inv.organizations.name}.`}
            action={`Open workspace`}
            onAction={() => navigate(`/app/${inv.organizations.slug}`)}
          />
        )}

        {status === 'valid' && inv && (
          <>
            <div style={{ textAlign: 'center' }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: t.text, margin: '0 0 8px', letterSpacing: '-0.02em' }}>
                You're invited to join
              </h2>
              <p style={{ fontSize: 18, fontWeight: 600, color: t.accent, margin: 0 }}>
                {inv.organizations.name}
              </p>
              {inv.projects && (
                <p style={{ fontSize: 13, color: t.textSub, margin: '6px 0 0' }}>
                  Project: {inv.projects.name}
                </p>
              )}
              <p style={{ fontSize: 12, color: t.textMuted, margin: '6px 0 0' }}>
                Role: <strong style={{ color: t.textSub }}>{inv.role}</strong>
              </p>
            </div>

            <AcceptBtn onClick={handleAccept} busy={busy} />

            <p style={{ fontSize: 11, color: t.textMuted, textAlign: 'center', margin: 0 }}>
              Accepting as <strong style={{ color: t.textSub }}>{user?.email}</strong>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function StatusCard({ title, body, action, onAction }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
      <div>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: t.text, margin: '0 0 8px' }}>{title}</h2>
        <p style={{ fontSize: 13, color: t.textSub, margin: 0 }}>{body}</p>
      </div>
      <ActionBtn onClick={onAction}>{action}</ActionBtn>
    </div>
  );
}

function AcceptBtn({ onClick, busy }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={busy}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        width: '100%', padding: '11px 0',
        background: busy ? t.surface3 : hov ? '#d45830' : t.accent,
        color: busy ? t.textMuted : '#000',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 14, fontWeight: 600, fontFamily: t.font,
        cursor: busy ? 'default' : 'pointer', transition: t.trans,
      }}
    >
      {busy ? 'Joining…' : 'Accept invitation'}
    </button>
  );
}

function ActionBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '9px 20px',
        background: hov ? t.surface3 : t.surface2,
        color: t.text, border: `1px solid ${t.border}`,
        borderRadius: t.r.lg, fontSize: 13, fontWeight: 500,
        fontFamily: t.font, cursor: 'pointer', transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/InvitePage.jsx
git commit -m "feat: add InvitePage — accept org/project invitations by token"
```

---

## Task 7: Deploy

- [ ] **Step 1: Deploy to Vercel**

```bash
vercel --prod
```

Expected: build succeeds, aliased to `https://alreddy.vercel.app`.

- [ ] **Step 2: Smoke test checklist**

1. **Onboarding** — sign in as a user with no org → lands on `/app/new` → complete wizard → redirects to project view
2. **New project** — in OrgDashboard, click "+ New project" → fill name → created → navigates to new project
3. **Members link** — click "Members" in sidebar → lands on `/app/:orgSlug/members` → table shows current members
4. **Invite** — click "+ Invite" → fill email + role → generate link → copy → open in private window → accept → user now in org
5. **Role change** — change a member's role via dropdown → reload → change persists
6. **Remove member** — remove a member → they disappear from table

---

## Self-review notes

- All 6 spec requirements for Phase 2 are covered: Onboarding, Org Dashboard (new project), Project View routing (Members link in sidebar is org-level, not project tabs — those are Phase 3), Org Members, Invite flow.
- Project View tabs (Decks / Templates) not included — templates are Phase 3 content; the Decks tab already works as the default DeckList view. Tab chrome can be added when Templates feature is built.
- `invitations` RLS: the INSERT policy in migration 005 checks `get_project_role(project_id) = 'admin' OR is_org_admin(org_id)`. The invite modal is only shown to org admins/owners (`canEdit`), so RLS will pass.
- `invitations` SELECT: currently only org admins can read invitations (per RLS). The `InvitePage` reads invitations by token — this needs public read or a policy allowing read by token. A migration fix is needed (see Task 6 note below).

### Required RLS fix — invitations public read

The InvitePage reads an invitation by token without auth context (well, the user is logged in, but they're not in `org_members` yet). The current RLS only allows org admins to SELECT. We need to allow any authenticated user to read an invitation by token.

Add this before the Task 6 commit — add to a new migration `supabase/migrations/007_invite_rls_fix.sql`:

```sql
-- Allow any authenticated user to read invitations by token (needed for InvitePage)
CREATE POLICY "invitations_read_by_token"
  ON invitations FOR SELECT
  TO authenticated
  USING (true);
```

Then apply via Supabase Dashboard → SQL Editor.
