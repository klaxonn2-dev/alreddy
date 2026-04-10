# Phase 3 — Settings & Auth Options Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add email/password + magic link auth to the login page, per-project auth settings UI, org settings with plan limits display, and domain restriction enforcement in the invite flow.

**Architecture:** Five tasks. No new Supabase migrations — `project_auth_settings` table already exists (migration 005). Auth additions use Supabase's built-in `signInWithPassword`, `signUp`, `signInWithOtp`, and `resetPasswordForEmail` APIs. Settings pages use upsert pattern for `project_auth_settings` (no row guaranteed to exist for a project). Domain restriction is validated client-side in the invite modal before creating the invitation record.

**Tech Stack:** React 18 + React Router v6 + Vite + Supabase JS client + existing design tokens (`src/tokens.js`)

---

## Codebase snapshot

| File | Current state |
|------|---------------|
| `src/pages/AuthPage.jsx` | Google OAuth only. No email/password, no magic link, no sign up, no ?next= redirect handling. |
| `src/App.jsx` | Missing routes: `/app/:orgSlug/settings`, `/app/:orgSlug/:projectSlug/settings`. |
| `src/layouts/OrgLayout.jsx` | Sidebar: projects + Members. Missing Settings links (org-level and project-level). |
| `src/pages/OrgSettings.jsx` | Does not exist. |
| `src/pages/ProjectSettings.jsx` | Does not exist. |
| `src/pages/OrgMembers.jsx` | Invite modal creates invitations without checking project domain restriction. |
| `src/tokens.js` | Has `t.accentHover`, `t.accent`, `t.surface1/2/3`, `t.border`, `t.borderHover`, `t.text`, `t.textSub`, `t.textMuted`, `t.font`, `t.r.*`, `t.trans`, `t.ease`. |

## File map

| File | Action | Responsibility |
|------|--------|----------------|
| `src/pages/AuthPage.jsx` | **Modify** | Add email/password + magic link + sign up + forgot password + `?next=` redirect |
| `src/pages/OrgSettings.jsx` | **Create** | Org name edit + plan limits display |
| `src/pages/ProjectSettings.jsx` | **Create** | Auth settings toggles + domain restriction + rename/delete project |
| `src/layouts/OrgLayout.jsx` | **Modify** | Add "Project Settings" sub-item for active project + "Org Settings" link |
| `src/App.jsx` | **Modify** | Add `/app/:orgSlug/settings` and `/app/:orgSlug/:projectSlug/settings` routes |
| `src/pages/OrgMembers.jsx` | **Modify** | Validate email domain against project's `domain_restriction` in invite modal |

---

## Task 1: AuthPage — email/password + magic link + sign up + forgot password

**Files:**
- Modify: `src/pages/AuthPage.jsx`

Full file replacement. Adds: Sign in / Sign up tab toggle, email+password auth, magic link auth, forgot password flow, `?next=` param redirect.

- [ ] **Step 1: Replace `src/pages/AuthPage.jsx`**

```jsx
import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('signin'); // signin | signup | forgot
  const [authMethod, setAuthMethod] = useState('password'); // password | magic
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [visible, setVisible] = useState(false);

  const next = new URLSearchParams(location.search).get('next') || '/app';

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [user, loading, navigate, next]);

  useEffect(() => {
    const id = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(id);
  }, []);

  const switchMode = (m) => { setMode(m); setError(''); setSent(''); };
  const switchMethod = (m) => { setAuthMethod(m); setError(''); setSent(''); };

  const handleGoogle = async () => {
    try {
      setBusy(true);
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + next },
      });
    } catch {
      setError('Google sign-in failed.');
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    setSent('');

    if (mode === 'forgot') {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + '/app',
      });
      if (err) setError(err.message);
      else setSent('Check your email for a password reset link.');
      setBusy(false);
      return;
    }

    if (authMethod === 'magic') {
      const { error: err } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin + next },
      });
      if (err) setError(err.message);
      else setSent('Magic link sent — check your email.');
      setBusy(false);
      return;
    }

    if (!password) { setError('Enter your password.'); setBusy(false); return; }

    if (mode === 'signup') {
      const { error: err } = await supabase.auth.signUp({
        email: email.trim(), password,
        options: { emailRedirectTo: window.location.origin + next },
      });
      if (err) setError(err.message);
      else setSent('Account created — check your email to confirm.');
      setBusy(false);
      return;
    }

    // sign in with password
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim(), password,
    });
    if (err) { setError(err.message); setBusy(false); }
    // success: onAuthStateChange in AuthContext updates user → useEffect above redirects
  };

  const isForgot = mode === 'forgot';
  const showPassword = !isForgot && authMethod === 'password';

  return (
    <div style={{
      minHeight: '100dvh', display: 'flex',
      alignItems: 'center', justifyContent: 'center', fontFamily: t.font,
    }}>
      <div style={{
        width: 340, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(12px)',
        transition: 'opacity 500ms cubic-bezier(0.32,0.72,0,1), transform 500ms cubic-bezier(0.32,0.72,0,1)',
      }}>
        <LogoMark size={28} />

        <div style={{ width: '100%', height: 1, background: t.border }} />

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Sign in / Sign up toggle */}
          {!isForgot && (
            <div style={{ display: 'flex', gap: 0, background: t.surface2, borderRadius: t.r.lg, padding: 3 }}>
              {['signin', 'signup'].map(m => (
                <button key={m} onClick={() => switchMode(m)}
                  style={{
                    flex: 1, padding: '6px 0', border: 'none',
                    background: mode === m ? t.surface3 : 'transparent',
                    color: mode === m ? t.text : t.textMuted,
                    borderRadius: t.r.md,
                    fontSize: 12, fontWeight: mode === m ? 600 : 400,
                    fontFamily: t.font, cursor: 'pointer', transition: t.trans,
                  }}>
                  {m === 'signin' ? 'Sign in' : 'Sign up'}
                </button>
              ))}
            </div>
          )}

          {/* Forgot password header */}
          {isForgot && (
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: 0 }}>Reset password</p>
              <p style={{ fontSize: 12, color: t.textMuted, margin: '4px 0 0' }}>
                Enter your email to receive a reset link.
              </p>
            </div>
          )}

          {/* Google OAuth */}
          {!isForgot && <GoogleButton loading={busy} onClick={handleGoogle} />}

          {/* or divider */}
          {!isForgot && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, height: 1, background: t.border }} />
              <span style={{ fontSize: 11, color: t.textMuted }}>or</span>
              <div style={{ flex: 1, height: 1, background: t.border }} />
            </div>
          )}

          {/* Email input */}
          <AuthInput
            type="email" placeholder="Email"
            value={email} onChange={setEmail}
            onEnter={handleSubmit}
          />

          {/* Auth method toggle */}
          {!isForgot && (
            <div style={{ display: 'flex', gap: 12 }}>
              {['password', 'magic'].map(m => (
                <button key={m} onClick={() => switchMethod(m)}
                  style={{
                    background: 'none', border: 'none', padding: '0 0 1px',
                    fontSize: 11,
                    color: authMethod === m ? t.accent : t.textMuted,
                    borderBottom: `1px solid ${authMethod === m ? t.accent : 'transparent'}`,
                    fontFamily: t.font, cursor: 'pointer', transition: t.trans,
                  }}>
                  {m === 'password' ? 'Password' : 'Magic link'}
                </button>
              ))}
            </div>
          )}

          {/* Password input */}
          {showPassword && (
            <AuthInput
              type="password" placeholder="Password"
              value={password} onChange={setPassword}
              onEnter={handleSubmit}
            />
          )}

          {/* Error / success messages */}
          {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
          {sent && <p style={{ fontSize: 12, color: '#68d391', margin: 0 }}>{sent}</p>}

          {/* Submit */}
          {!sent && (
            <SubmitBtn onClick={handleSubmit} busy={busy} disabled={!email.trim()}>
              {isForgot ? 'Send reset link' :
               authMethod === 'magic' ? 'Send magic link' :
               mode === 'signup' ? 'Create account' : 'Sign in'}
            </SubmitBtn>
          )}

          {/* Forgot password link */}
          {mode === 'signin' && authMethod === 'password' && !sent && (
            <button onClick={() => switchMode('forgot')}
              style={{
                background: 'none', border: 'none', padding: 0,
                fontSize: 11, color: t.textMuted, fontFamily: t.font,
                cursor: 'pointer', textAlign: 'center', width: '100%',
              }}>
              Forgot password?
            </button>
          )}

          {/* Back from forgot */}
          {isForgot && (
            <button onClick={() => switchMode('signin')}
              style={{
                background: 'none', border: 'none', padding: 0,
                fontSize: 11, color: t.textMuted, fontFamily: t.font,
                cursor: 'pointer', textAlign: 'center', width: '100%',
              }}>
              ← Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AuthInput({ type, placeholder, value, onChange, onEnter }) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      type={type} placeholder={placeholder}
      value={value} onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        width: '100%', padding: '9px 12px',
        background: t.surface2,
        border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md,
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
        transition: t.trans,
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

function SubmitBtn({ children, onClick, busy, disabled }) {
  const [hov, setHov] = useState(false);
  const off = disabled || busy;
  return (
    <button onClick={onClick} disabled={off}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        width: '100%', padding: '10px 0',
        background: off ? t.surface3 : hov ? t.accentHover : t.accent,
        color: off ? t.textMuted : '#000',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: off ? 'default' : 'pointer', transition: t.trans,
      }}>
      {busy ? '…' : children}
    </button>
  );
}

function GoogleButton({ loading, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} disabled={loading}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', padding: '10px 16px',
        background: hov ? '#f0f0f0' : '#ffffff', color: '#111',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: loading ? 'default' : 'pointer', opacity: loading ? 0.55 : 1,
        transform: pressed ? 'scale(0.98) translateY(1px)' : 'scale(1)',
        transition: t.trans,
        boxShadow: hov ? '0 4px 16px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.2)',
      }}>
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
git commit -m "feat: add email/password, magic link, sign up, forgot password to AuthPage"
```

---

## Task 2: Routing + OrgLayout sidebar Settings links

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/layouts/OrgLayout.jsx`
- Create: `src/pages/OrgSettings.jsx` (stub — replaced in Task 3)
- Create: `src/pages/ProjectSettings.jsx` (stub — replaced in Task 4)

### Step 1: Create stubs

**`src/pages/OrgSettings.jsx`:**
```jsx
export default function OrgSettings() { return null; }
```

**`src/pages/ProjectSettings.jsx`:**
```jsx
export default function ProjectSettings() { return null; }
```

### Step 2: Update `src/App.jsx`

Add imports after existing page imports:
```jsx
import OrgSettings     from './pages/OrgSettings';
import ProjectSettings from './pages/ProjectSettings';
```

Replace the `/app/:orgSlug` route subtree (inside the `<AppShell>` block) with:
```jsx
<Route path="/app/:orgSlug" element={<OrgLayout />}>
  <Route index                        element={<OrgDashboard />} />
  <Route path="members"               element={<OrgMembers />} />
  <Route path="settings"              element={<OrgSettings />} />
  <Route path=":projectSlug">
    <Route index                      element={<ProjectView />} />
    <Route path="settings"            element={<ProjectSettings />} />
  </Route>
</Route>
```

### Step 3: Update `src/layouts/OrgLayout.jsx`

Full file replacement — adds `onSettings`, `onProjectSettings` detection and two new sidebar items:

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

  const onMembers        = location.pathname === `/app/${orgSlug}/members`;
  const onOrgSettings    = location.pathname === `/app/${orgSlug}/settings`;
  const onProjSettings   = projectSlug && location.pathname === `/app/${orgSlug}/${projectSlug}/settings`;

  const projActive = (slug) => slug === projectSlug && !onMembers && !onOrgSettings;

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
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
          <div key={p.id}>
            <SidebarItem
              label={p.name}
              active={projActive(p.slug) && !onProjSettings}
              onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
            />
            {/* Show Project Settings sub-item only for active project */}
            {p.slug === projectSlug && (
              <SidebarItem
                label="Settings"
                active={!!onProjSettings}
                onClick={() => navigate(`/app/${orgSlug}/${p.slug}/settings`)}
                icon="⚙"
                indent
              />
            )}
          </div>
        ))}

        <div style={{ margin: '12px 12px', height: 1, background: t.border }} />
        <SidebarItem
          label="Members"
          active={onMembers}
          onClick={() => navigate(`/app/${orgSlug}/members`)}
          icon="👥"
        />
        <SidebarItem
          label="Settings"
          active={onOrgSettings}
          onClick={() => navigate(`/app/${orgSlug}/settings`)}
          icon="⚙"
        />
      </aside>

      <main style={{ flex: 1, overflow: 'auto' }}>
        <Outlet />
      </main>
    </div>
  );
}

function SidebarItem({ label, active, onClick, icon, indent }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        width: '100%', padding: indent ? '5px 12px 5px 28px' : '7px 12px',
        background: active ? t.surface2 : hov ? t.surface1 : 'transparent',
        border: 'none',
        borderLeft: `2px solid ${active ? t.accent : 'transparent'}`,
        color: active ? t.text : indent ? t.textMuted : t.textSub,
        fontSize: indent ? 12 : 13,
        fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: t.trans,
      }}
    >
      {icon && <span style={{ fontSize: 11, opacity: 0.6 }}>{icon}</span>}
      {label}
    </button>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/pages/OrgSettings.jsx src/pages/ProjectSettings.jsx src/App.jsx src/layouts/OrgLayout.jsx
git commit -m "feat: add /settings routes and Settings links to sidebar"
```

---

## Task 3: OrgSettings page

**Files:**
- Modify: `src/pages/OrgSettings.jsx` (replace stub)

Displays org name (editable), plan badge, usage progress bars (projects used/max, members used/max).

- [ ] **Step 1: Replace `src/pages/OrgSettings.jsx`**

```jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgSettings() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [projectCount, setProjectCount] = useState(0);
  const [memberCount, setMemberCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orgSlug || !user) return;
    async function load() {
      setLoading(true);
      const { data: orgData } = await supabase
        .from('organizations')
        .select('id, name, slug, plan, plan_limits')
        .eq('slug', orgSlug)
        .single();
      if (!orgData) { setLoading(false); return; }
      setOrg(orgData);
      setName(orgData.name);

      const [{ count: pc }, { count: mc }] = await Promise.all([
        supabase.from('projects').select('id', { count: 'exact', head: true }).eq('org_id', orgData.id),
        supabase.from('org_members').select('user_id', { count: 'exact', head: true }).eq('org_id', orgData.id),
      ]);
      setProjectCount(pc ?? 0);
      setMemberCount(mc ?? 0);
      setLoading(false);
    }
    load();
  }, [orgSlug, user]);

  const handleSaveName = async () => {
    if (!name.trim() || name === org.name) return;
    setSaving(true);
    setError('');
    const { error: err } = await supabase
      .from('organizations')
      .update({ name: name.trim() })
      .eq('id', org.id);
    if (err) { setError(err.message); setSaving(false); return; }
    setOrg(prev => ({ ...prev, name: name.trim() }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!confirm(`Delete organization "${org.name}"? All projects and decks will be permanently deleted.`)) return;
    const { error: err } = await supabase.from('organizations').delete().eq('id', org.id);
    if (err) { setError(err.message); return; }
    navigate('/app', { replace: true });
  };

  if (loading) return <Spinner />;

  const limits = org.plan_limits || { max_projects: 1, max_members: 5 };

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 560 }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          Organization
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Settings
        </h1>
      </div>

      {/* General */}
      <Section title="General">
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Organization name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <SettingsInput value={name} onChange={setName} onEnter={handleSaveName} />
            <SaveBtn onClick={handleSaveName} busy={saving} disabled={!name.trim() || name === org.name}>
              {saved ? 'Saved' : 'Save'}
            </SaveBtn>
          </div>
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Slug</span>
          <span style={{ fontSize: 13, color: t.textMuted, fontFamily: 'monospace' }}>{org.slug}</span>
        </div>
        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
      </Section>

      {/* Plan */}
      <Section title="Plan">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <span style={{ fontSize: 13, color: t.text, fontWeight: 600, textTransform: 'capitalize' }}>{org.plan}</span>
          <PlanBadge plan={org.plan} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <LimitBar label="Projects" used={projectCount} max={limits.max_projects} />
          <LimitBar label="Members" used={memberCount} max={limits.max_members} />
        </div>
      </Section>

      {/* Danger zone */}
      <Section title="Danger zone" danger>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>Delete organization</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '2px 0 0' }}>
              Permanently deletes all projects, decks, and members.
            </p>
          </div>
          <DangerBtn onClick={handleDelete}>Delete</DangerBtn>
        </div>
      </Section>
    </div>
  );
}

function Section({ title, children, danger }) {
  return (
    <div style={{
      background: t.surface1,
      border: `1px solid ${danger ? '#f5656533' : t.border}`,
      borderRadius: t.r['2xl'],
      padding: '20px 24px',
      marginBottom: 16,
      display: 'flex', flexDirection: 'column', gap: 16,
    }}>
      <p style={{
        fontSize: 11, fontWeight: 600,
        color: danger ? '#f56565' : t.textMuted,
        textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0,
      }}>{title}</p>
      {children}
    </div>
  );
}

function SettingsInput({ value, onChange, onEnter }) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        flex: 1, padding: '8px 12px',
        background: t.surface2, border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md,
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none', transition: t.trans,
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

function SaveBtn({ children, onClick, busy, disabled }) {
  const [hov, setHov] = useState(false);
  const off = disabled || busy;
  return (
    <button onClick={onClick} disabled={off}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 16px',
        background: off ? t.surface3 : hov ? t.accentHover : t.accent,
        color: off ? t.textMuted : '#000', border: 'none',
        borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
        fontFamily: t.font, cursor: off ? 'default' : 'pointer', transition: t.trans,
        whiteSpace: 'nowrap',
      }}>
      {busy ? '…' : children}
    </button>
  );
}

function DangerBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '7px 16px',
        background: hov ? '#f56565' : 'transparent',
        color: hov ? '#000' : '#f56565',
        border: '1px solid #f56565',
        borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
        fontFamily: t.font, cursor: 'pointer', transition: t.trans,
        whiteSpace: 'nowrap',
      }}>
      {children}
    </button>
  );
}

function PlanBadge({ plan }) {
  const colors = {
    free:       { bg: t.surface3, color: t.textSub },
    pro:        { bg: '#5aa8f533', color: '#5aa8f5' },
    enterprise: { bg: t.accent + '22', color: t.accent },
  };
  const c = colors[plan] ?? colors.free;
  return (
    <span style={{
      padding: '2px 8px', borderRadius: t.r.sm,
      background: c.bg, color: c.color,
      fontSize: 11, fontWeight: 600, textTransform: 'capitalize',
    }}>{plan}</span>
  );
}

function LimitBar({ label, used, max }) {
  const pct = max === 0 ? 0 : Math.min(100, Math.round((used / max) * 100));
  const color = pct >= 100 ? '#f56565' : pct >= 80 ? '#f6ad55' : t.accent;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontSize: 12, color: t.textSub }}>{label}</span>
        <span style={{ fontSize: 11, color: t.textMuted }}>{used} / {max === -1 ? '∞' : max}</span>
      </div>
      {max !== -1 && (
        <div style={{ height: 4, background: t.surface3, borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 500ms ease' }} />
        </div>
      )}
    </div>
  );
}

function Spinner() {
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
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/OrgSettings.jsx
git commit -m "feat: add OrgSettings page — name edit, plan limits display"
```

---

## Task 4: ProjectSettings page

**Files:**
- Modify: `src/pages/ProjectSettings.jsx` (replace stub)

Auth settings toggles (allow_google, allow_email, require_email_confirmation), domain restriction list input, rename project, delete project. Uses `upsert` for `project_auth_settings` (no row guaranteed to exist).

- [ ] **Step 1: Replace `src/pages/ProjectSettings.jsx`**

```jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function ProjectSettings() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [authSettings, setAuthSettings] = useState({
    allow_google: true,
    allow_email: false,
    domain_restriction: [],
    require_email_confirmation: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [domainInput, setDomainInput] = useState('');
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    if (!orgSlug || !projectSlug || !user) return;
    async function load() {
      setLoading(true);
      const { data: proj } = await supabase
        .from('projects')
        .select('id, slug, name, org_id, organizations!inner(slug)')
        .eq('organizations.slug', orgSlug)
        .eq('slug', projectSlug)
        .single();
      if (!proj) { setLoading(false); return; }
      setProject(proj);
      setNewName(proj.name);

      const { data: authData } = await supabase
        .from('project_auth_settings')
        .select('*')
        .eq('project_id', proj.id)
        .maybeSingle();
      if (authData) {
        setAuthSettings({
          allow_google: authData.allow_google,
          allow_email: authData.allow_email,
          domain_restriction: authData.domain_restriction || [],
          require_email_confirmation: authData.require_email_confirmation,
        });
      }
      setLoading(false);
    }
    load();
  }, [orgSlug, projectSlug, user]);

  const handleSaveAuth = async () => {
    setSaving(true);
    setError('');
    const { error: err } = await supabase
      .from('project_auth_settings')
      .upsert({ project_id: project.id, ...authSettings }, { onConflict: 'project_id' });
    if (err) { setError(err.message); setSaving(false); return; }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  const addDomain = () => {
    const d = domainInput.trim().replace(/^@/, '').toLowerCase();
    if (!d || authSettings.domain_restriction.includes(d)) { setDomainInput(''); return; }
    setAuthSettings(prev => ({ ...prev, domain_restriction: [...prev.domain_restriction, d] }));
    setDomainInput('');
  };

  const removeDomain = (d) => {
    setAuthSettings(prev => ({ ...prev, domain_restriction: prev.domain_restriction.filter(x => x !== d) }));
  };

  const handleRename = async () => {
    if (!newName.trim() || newName === project.name) return;
    setRenaming(true);
    setError('');
    const { error: err } = await supabase
      .from('projects')
      .update({ name: newName.trim() })
      .eq('id', project.id);
    if (err) { setError(err.message); setRenaming(false); return; }
    setProject(prev => ({ ...prev, name: newName.trim() }));
    setRenaming(false);
  };

  const handleDelete = async () => {
    if (!confirm(`Delete project "${project.name}"? All decks will be permanently deleted.`)) return;
    const { error: err } = await supabase.from('projects').delete().eq('id', project.id);
    if (err) { setError(err.message); return; }
    navigate(`/app/${orgSlug}`, { replace: true });
  };

  if (loading) return <Spinner />;
  if (!project) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.textMuted, fontSize: 14, fontFamily: t.font }}>
      Project not found.
    </div>
  );

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 560 }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          {project.name}
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Project settings
        </h1>
      </div>

      {/* Auth settings */}
      <Section title="Authentication">
        <Toggle
          label="Allow Google sign-in"
          description="Members can join via Google OAuth."
          checked={authSettings.allow_google}
          onChange={v => setAuthSettings(prev => ({ ...prev, allow_google: v }))}
        />
        <Toggle
          label="Allow email sign-in"
          description="Members can sign in with email and password."
          checked={authSettings.allow_email}
          onChange={v => setAuthSettings(prev => ({ ...prev, allow_email: v }))}
        />
        <Toggle
          label="Require email confirmation"
          description="New accounts must verify email before accessing this project."
          checked={authSettings.require_email_confirmation}
          onChange={v => setAuthSettings(prev => ({ ...prev, require_email_confirmation: v }))}
        />

        {/* Domain restriction */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <p style={{ fontSize: 12, fontWeight: 500, color: t.textSub, margin: 0 }}>Domain restriction</p>
            <p style={{ fontSize: 11, color: t.textMuted, margin: '2px 0 0' }}>
              Only allow invites from these email domains. Leave empty to allow any domain.
            </p>
          </div>
          {/* Tag list */}
          {authSettings.domain_restriction.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {authSettings.domain_restriction.map(d => (
                <span key={d} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  padding: '3px 8px', background: t.surface3,
                  borderRadius: t.r.sm, fontSize: 12, color: t.textSub,
                }}>
                  @{d}
                  <button onClick={() => removeDomain(d)}
                    style={{
                      background: 'none', border: 'none', padding: 0,
                      color: t.textMuted, cursor: 'pointer', fontSize: 13, lineHeight: 1,
                    }}>×</button>
                </span>
              ))}
            </div>
          )}
          {/* Add domain input */}
          <div style={{ display: 'flex', gap: 8 }}>
            <DomainInput
              value={domainInput}
              onChange={setDomainInput}
              onEnter={addDomain}
              placeholder="company.com"
            />
            <SaveBtn onClick={addDomain} disabled={!domainInput.trim()}>Add</SaveBtn>
          </div>
        </div>

        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <SaveBtn onClick={handleSaveAuth} busy={saving} disabled={false}>
            {saved ? 'Saved ✓' : saving ? '…' : 'Save changes'}
          </SaveBtn>
        </div>
      </Section>

      {/* Rename */}
      <Section title="General">
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Project name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <SettingsInput value={newName} onChange={setNewName} onEnter={handleRename} />
            <SaveBtn onClick={handleRename} busy={renaming} disabled={!newName.trim() || newName === project.name}>
              Rename
            </SaveBtn>
          </div>
        </label>
      </Section>

      {/* Danger zone */}
      <Section title="Danger zone" danger>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>Delete project</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '2px 0 0' }}>
              Permanently deletes all decks in this project.
            </p>
          </div>
          <DangerBtn onClick={handleDelete}>Delete</DangerBtn>
        </div>
      </Section>
    </div>
  );
}

function Toggle({ label, description, checked, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
      <div>
        <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>{label}</p>
        {description && <p style={{ fontSize: 11, color: t.textMuted, margin: '2px 0 0' }}>{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        style={{
          width: 36, height: 20, borderRadius: 10, border: 'none',
          background: checked ? t.accent : t.surface3,
          cursor: 'pointer', position: 'relative', flexShrink: 0,
          transition: 'background 200ms ease',
        }}
      >
        <span style={{
          position: 'absolute', top: 3, left: checked ? 19 : 3,
          width: 14, height: 14, borderRadius: '50%',
          background: checked ? '#000' : t.textMuted,
          transition: 'left 200ms ease',
        }} />
      </button>
    </div>
  );
}

function DomainInput({ value, onChange, onEnter, placeholder }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
      <span style={{ fontSize: 13, color: t.textMuted }}>@</span>
      <input
        value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
        style={{
          flex: 1, padding: '8px 12px',
          background: t.surface2, border: `1px solid ${focused ? t.accent : t.border}`,
          borderRadius: t.r.md, fontSize: 13, color: t.text,
          fontFamily: t.font, outline: 'none', transition: t.trans,
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </div>
  );
}

function Section({ title, children, danger }) {
  return (
    <div style={{
      background: t.surface1,
      border: `1px solid ${danger ? '#f5656533' : t.border}`,
      borderRadius: t.r['2xl'], padding: '20px 24px',
      marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 16,
    }}>
      <p style={{
        fontSize: 11, fontWeight: 600,
        color: danger ? '#f56565' : t.textMuted,
        textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0,
      }}>{title}</p>
      {children}
    </div>
  );
}

function SettingsInput({ value, onChange, onEnter }) {
  const [focused, setFocused] = useState(false);
  return (
    <input value={value} onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        flex: 1, padding: '8px 12px',
        background: t.surface2, border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md, fontSize: 13, color: t.text,
        fontFamily: t.font, outline: 'none', transition: t.trans,
      }}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
  );
}

function SaveBtn({ children, onClick, busy, disabled }) {
  const [hov, setHov] = useState(false);
  const off = disabled || busy;
  return (
    <button onClick={onClick} disabled={off}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '8px 16px',
        background: off ? t.surface3 : hov ? t.accentHover : t.accent,
        color: off ? t.textMuted : '#000', border: 'none',
        borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
        fontFamily: t.font, cursor: off ? 'default' : 'pointer',
        transition: t.trans, whiteSpace: 'nowrap',
      }}>
      {busy ? '…' : children}
    </button>
  );
}

function DangerBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '7px 16px',
        background: hov ? '#f56565' : 'transparent',
        color: hov ? '#000' : '#f56565',
        border: '1px solid #f56565', borderRadius: t.r.md,
        fontSize: 12, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer', transition: t.trans, whiteSpace: 'nowrap',
      }}>
      {children}
    </button>
  );
}

function Spinner() {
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
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/ProjectSettings.jsx
git commit -m "feat: add ProjectSettings page — auth toggles, domain restriction, rename, delete"
```

---

## Task 5: Domain restriction enforcement in invite modal + deploy

**Files:**
- Modify: `src/pages/OrgMembers.jsx`

When a project is selected in the invite modal, check that project's `domain_restriction`. If the restriction is set and the email's domain doesn't match, show an error before creating the invitation.

- [ ] **Step 1: Read `src/pages/OrgMembers.jsx` and locate the `InviteModal` component and `handleInvite` function**

The `handleInvite` function currently:
1. Validates `email.trim()`
2. Generates a UUID token
3. Inserts the invitation

Update `handleInvite` to check domain restriction **before** inserting. The new logic between the `if (!email.trim() || busy) return;` guard and the token generation:

Find the `handleInvite` function inside `InviteModal`. Replace it with:

```js
  const handleInvite = async () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError('');

    // Check domain restriction if a project is selected
    if (projectId) {
      const { data: authSettings } = await supabase
        .from('project_auth_settings')
        .select('domain_restriction')
        .eq('project_id', projectId)
        .maybeSingle();
      const domains = authSettings?.domain_restriction;
      if (domains && domains.length > 0) {
        const emailDomain = email.trim().toLowerCase().split('@')[1];
        if (!emailDomain || !domains.includes(emailDomain)) {
          setError(`This project only allows invites from: ${domains.map(d => '@' + d).join(', ')}`);
          setBusy(false);
          return;
        }
      }
    }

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
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/OrgMembers.jsx
git commit -m "feat: enforce domain restriction in invite modal"
```

- [ ] **Step 3: Deploy**

```bash
vercel --prod
```

Expected: build succeeds, aliased to `https://alreddy.vercel.app`.

- [ ] **Step 4: Smoke test checklist**

1. **Auth page** — `/login` shows Sign in / Sign up tabs, Google button, email input, Password / Magic link toggle, submit button
2. **Sign up** — create account with email+password → "Account created — check your email" message
3. **Magic link** — switch to Magic link tab, enter email, submit → "Magic link sent" message
4. **Forgot password** — click "Forgot password?" → enter email → "Check your email" message
5. **?next= redirect** — open `/invite/sometoken` without session → lands on `/login?next=/invite/sometoken` → after login, returns to invite page
6. **Org Settings** — navigate to `/app/:orgSlug/settings` via sidebar → org name editable, plan + limits visible
7. **Project Settings** — click "Settings" sub-item under active project → toggles work, domain restriction add/remove, rename project
8. **Domain restriction** — add `appflame.com` to a project's domain restriction → in invite modal, selecting that project + entering `user@gmail.com` shows error

---

## Self-review notes

- All Phase 3 spec requirements covered: email/password + magic link auth, project_auth_settings UI (toggles + domain restriction), org settings (name + plan display), domain restriction enforcement in invite.
- `project_auth_settings` row may not exist for existing projects (created before this UI) — `maybeSingle()` + defaults handles this correctly. `upsert` with `onConflict: 'project_id'` creates or updates.
- AuthPage note: Email and Magic link auth require "Email" provider to be enabled in Supabase Dashboard → Authentication → Providers. The code is wired up; users need to enable the provider manually.
- `plan_limits.max_decks` is not shown in OrgSettings because decks are per-project (not per-org). This matches the spec's plan limits structure.
