# Skills Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a four-tier skill system (service → org → project → presentation) where skills are text prompts injected into Claude's system prompt at generation time.

**Architecture:** Single `skills` Supabase table with RLS per level. Shared `SkillsManager` React component used by a full-page `SkillsPage` (org/project entry) and a `SkillsPanel` slide-over (editor entry). The `generate-slide-html` edge function fetches skills via `service_role` and prepends them to the system prompt.

**Tech stack:** React (inline styles, `t` tokens from `../tokens`), Supabase (Postgres + RLS + Edge Functions), `@phosphor-icons/react` (weight="bold")

---

## File Map

| File | Action | Purpose |
|------|--------|---------|
| `supabase/migrations/020_skills.sql` | Create | Table + RLS + admin config |
| `src/components/SkillsManager.jsx` | Create | Shared tab UI — used by page and panel |
| `src/pages/SkillsPage.jsx` | Create | Full-page wrapper for org/project entry |
| `src/components/SkillsPanel.jsx` | Create | Slide-over wrapper for editor entry |
| `src/pages/ServiceSkillsPage.jsx` | Replace stub | Admin CRUD for service-level skills |
| `src/layouts/OrgLayout.jsx` | Modify | Add Skills sidebar item |
| `src/layouts/ProjectLayout.jsx` | Modify | Add Skills sidebar item |
| `src/App.jsx` | Modify | Add /skills routes |
| `src/components/DesignerPanel.jsx` | Modify | Pass `projectId` to edge function |
| `src/components/SectionEditor.jsx` | Modify | Pass `projectId` to edge function |
| `src/pages/TemplateBuilder.jsx` | Modify | Pass `projectId` to panels |
| `supabase/functions/generate-slide-html/index.ts` | Modify | Fetch + inject skills into system prompt |

---

## Task 1: DB Migration

**Files:**
- Create: `supabase/migrations/020_skills.sql`

- [ ] **Step 1: Write the migration file**

```sql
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
```

- [ ] **Step 2: Apply the migration via Supabase SQL Editor**

Open https://supabase.com/dashboard/project/pppfjhtsbhzdarcrlymt/sql and paste the entire SQL above. Run it.

- [ ] **Step 3: Set admin email in the database**

In the same SQL editor, run (replacing with the actual admin email from `.env`):

```sql
ALTER DATABASE postgres SET app.admin_email = 'your@email.com';
```

- [ ] **Step 4: Verify the table exists**

In SQL Editor run:
```sql
SELECT id, name, level, enabled FROM skills LIMIT 5;
```
Expected: empty result set (no error).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/020_skills.sql
git commit -m "feat: add skills table with RLS"
```

---

## Task 2: SkillsManager Component

**Files:**
- Create: `src/components/SkillsManager.jsx`

The shared component used by both `SkillsPage` and `SkillsPanel`. Accepts a `levels` array — each entry is `{ level, ownerId, label, editable }` ordered from most general (org) to most specific (presentation). The deepest `editable: true` entry is the default active tab. Skills at non-editable tabs are shown read-only.

- [ ] **Step 1: Write `src/components/SkillsManager.jsx`**

```jsx
// src/components/SkillsManager.jsx
import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

// levels: [{ level, ownerId, label, editable }] — ordered general→specific
// defaultLevel: level string for initially active tab (defaults to last)
export default function SkillsManager({ levels, defaultLevel }) {
  const defaultIdx = defaultLevel
    ? Math.max(levels.findIndex(l => l.level === defaultLevel), 0)
    : levels.length - 1;
  const [activeIdx, setActiveIdx] = useState(defaultIdx);
  const [skillsByKey, setSkillsByKey] = useState({});

  const cacheKey = (l) => `${l.level}-${l.ownerId ?? 'null'}`;

  useEffect(() => { levels.forEach(loadLevel); }, []);

  async function loadLevel(lvl) {
    const key = cacheKey(lvl);
    let q = supabase.from('skills').select('*').eq('level', lvl.level);
    q = lvl.ownerId === null ? q.is('owner_id', null) : q.eq('owner_id', lvl.ownerId);
    const { data } = await q.order('created_at', { ascending: true });
    setSkillsByKey(prev => ({ ...prev, [key]: data || [] }));
  }

  const activeLevel = levels[activeIdx];
  const activeKey   = cacheKey(activeLevel);
  const parentLevels = levels.slice(0, activeIdx);

  async function handleToggle(skill, lvl) {
    const key = cacheKey(lvl);
    await supabase.from('skills').update({ enabled: !skill.enabled }).eq('id', skill.id);
    setSkillsByKey(prev => ({
      ...prev,
      [key]: prev[key].map(s => s.id === skill.id ? { ...s, enabled: !s.enabled } : s),
    }));
  }

  async function handleAdd(name, prompt) {
    const { data, error } = await supabase
      .from('skills')
      .insert({ name, prompt, level: activeLevel.level, owner_id: activeLevel.ownerId ?? null, enabled: true })
      .select().single();
    if (!error && data) {
      setSkillsByKey(prev => ({ ...prev, [activeKey]: [...(prev[activeKey] || []), data] }));
    }
    return { error };
  }

  async function handleUpdate(id, name, prompt) {
    const { error } = await supabase.from('skills').update({ name, prompt }).eq('id', id);
    if (!error) {
      setSkillsByKey(prev => ({
        ...prev,
        [activeKey]: prev[activeKey].map(s => s.id === id ? { ...s, name, prompt } : s),
      }));
    }
    return { error };
  }

  async function handleDelete(id) {
    await supabase.from('skills').delete().eq('id', id);
    setSkillsByKey(prev => ({
      ...prev,
      [activeKey]: prev[activeKey].filter(s => s.id !== id),
    }));
  }

  const activeSkills   = skillsByKey[activeKey] || [];
  const inheritedSkills = parentLevels.flatMap(l => skillsByKey[cacheKey(l)] || []);

  return (
    <div style={{ fontFamily: t.font }}>
      {levels.length > 1 && (
        <div style={{ display: 'flex', borderBottom: `1px solid ${t.border}`, marginBottom: 24 }}>
          {levels.map((l, i) => (
            <button
              key={l.level}
              onClick={() => setActiveIdx(i)}
              style={{
                padding: '8px 16px', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: t.font, fontSize: 13,
                fontWeight: activeIdx === i ? 600 : 400,
                color: activeIdx === i ? t.text : t.textMuted,
                borderBottom: activeIdx === i ? `2px solid ${t.accent}` : '2px solid transparent',
                marginBottom: -1, transition: 'color 150ms, border-color 150ms',
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}

      <SkillList
        skills={activeSkills}
        editable={activeLevel.editable}
        onToggle={(s) => handleToggle(s, activeLevel)}
        onAdd={handleAdd}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
      />

      {activeLevel.editable && inheritedSkills.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.08em',
            paddingTop: 16, borderTop: `1px solid ${t.border}`, margin: '0 0 10px',
          }}>
            Inherited
          </p>
          {inheritedSkills.map(s => (
            <SkillRow key={s.id} skill={s} editable={false} inherited />
          ))}
        </div>
      )}
    </div>
  );
}

function SkillList({ skills, editable, onToggle, onAdd, onUpdate, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm]     = useState({ name: '', prompt: '' });
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => { if (adding) nameRef.current?.focus(); }, [adding]);

  async function handleAdd() {
    if (!form.name.trim() || !form.prompt.trim()) return;
    setSaving(true);
    const { error } = await onAdd(form.name.trim(), form.prompt.trim());
    setSaving(false);
    if (!error) { setForm({ name: '', prompt: '' }); setAdding(false); }
  }

  if (!editable && skills.length === 0) {
    return <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>No skills at this level.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {skills.map(s => (
        <SkillRow
          key={s.id}
          skill={s}
          editable={editable}
          onToggle={() => onToggle(s)}
          onUpdate={onUpdate}
          onDelete={() => onDelete(s.id)}
        />
      ))}

      {editable && !adding && (
        <button
          onClick={() => setAdding(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 14px',
            border: `1px dashed ${t.border}`, borderRadius: t.r.xl,
            background: 'none', cursor: 'pointer',
            fontSize: 13, color: t.textMuted, fontFamily: t.font,
          }}
        >
          <span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Add skill
        </button>
      )}

      {editable && adding && (
        <div style={{
          padding: '14px 16px',
          border: `1px solid ${t.accent}`, borderRadius: t.r.xl,
          background: t.surface1, display: 'flex', flexDirection: 'column', gap: 10,
        }}>
          <input
            ref={nameRef}
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            placeholder="Skill name"
            style={{
              padding: '8px 12px', borderRadius: t.r.lg,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
            }}
          />
          <textarea
            value={form.prompt}
            onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))}
            placeholder="Instruction for Claude…"
            rows={3}
            style={{
              padding: '8px 12px', borderRadius: t.r.lg,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 13, color: t.text, fontFamily: t.font,
              outline: 'none', resize: 'vertical',
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              onClick={() => { setAdding(false); setForm({ name: '', prompt: '' }); }}
              style={{
                padding: '6px 14px', borderRadius: t.r.lg,
                border: `1px solid ${t.border}`, background: 'none',
                cursor: 'pointer', fontSize: 13, color: t.textSub, fontFamily: t.font,
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleAdd}
              disabled={saving || !form.name.trim() || !form.prompt.trim()}
              style={{
                padding: '6px 14px', borderRadius: t.r.lg, border: 'none',
                background: t.accent, cursor: saving ? 'not-allowed' : 'pointer',
                fontSize: 13, fontWeight: 600, color: '#fff', fontFamily: t.font,
                opacity: (!form.name.trim() || !form.prompt.trim()) ? 0.5 : 1,
              }}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SkillRow({ skill, editable, inherited, onToggle, onUpdate, onDelete }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing]   = useState(false);
  const [form, setForm]         = useState({ name: skill.name, prompt: skill.prompt });
  const [saving, setSaving]     = useState(false);
  const [hov, setHov]           = useState(false);

  async function handleSave() {
    if (!form.name.trim() || !form.prompt.trim()) return;
    setSaving(true);
    const { error } = await onUpdate(skill.id, form.name.trim(), form.prompt.trim());
    setSaving(false);
    if (!error) setEditing(false);
  }

  if (editing) {
    return (
      <div style={{
        padding: '14px 16px', border: `1px solid ${t.accent}`,
        borderRadius: t.r.xl, background: t.surface1,
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        <input
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          style={{
            padding: '8px 12px', borderRadius: t.r.lg,
            background: t.surface2, border: `1px solid ${t.border}`,
            fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
          }}
        />
        <textarea
          value={form.prompt}
          onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))}
          rows={3}
          style={{
            padding: '8px 12px', borderRadius: t.r.lg,
            background: t.surface2, border: `1px solid ${t.border}`,
            fontSize: 13, color: t.text, fontFamily: t.font,
            outline: 'none', resize: 'vertical',
          }}
        />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={() => { setEditing(false); setForm({ name: skill.name, prompt: skill.prompt }); }}
            style={{
              padding: '6px 14px', borderRadius: t.r.lg,
              border: `1px solid ${t.border}`, background: 'none',
              cursor: 'pointer', fontSize: 13, color: t.textSub, fontFamily: t.font,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '6px 14px', borderRadius: t.r.lg, border: 'none',
              background: t.accent, cursor: 'pointer',
              fontSize: 13, fontWeight: 600, color: '#fff', fontFamily: t.font,
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setMenuOpen(false); }}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 14px',
        background: hov && !inherited ? t.surface2 : (skill.enabled ? t.surface1 : 'transparent'),
        border: `1px solid ${skill.enabled ? t.border : 'transparent'}`,
        borderRadius: t.r.xl,
        opacity: inherited ? 0.5 : 1,
        transition: 'background 150ms, border-color 150ms',
        position: 'relative',
      }}
    >
      <span style={{
        flex: 1, fontSize: 13, fontWeight: 500,
        color: skill.enabled ? t.text : t.textMuted,
      }}>
        {skill.name}
      </span>

      {/* Toggle */}
      <button
        onClick={editable && !inherited ? onToggle : undefined}
        disabled={inherited}
        style={{
          width: 32, height: 18, borderRadius: 9, border: 'none', padding: 0,
          background: skill.enabled ? t.accent : t.surface3,
          cursor: inherited ? 'default' : 'pointer',
          position: 'relative', flexShrink: 0, transition: 'background 150ms',
        }}
      >
        <span style={{
          position: 'absolute',
          width: 14, height: 14, borderRadius: '50%', background: '#fff',
          top: 2, left: skill.enabled ? 16 : 2,
          transition: 'left 150ms cubic-bezier(0.23,1,0.32,1)',
        }} />
      </button>

      {/* Context menu (editable only) */}
      {editable && !inherited && (
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setMenuOpen(o => !o)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: hov ? t.textSub : 'transparent',
              fontSize: 16, padding: '0 2px',
              fontFamily: t.font, transition: 'color 150ms',
              lineHeight: 1,
            }}
          >
            ···
          </button>
          {menuOpen && (
            <div style={{
              position: 'absolute', right: 0, top: '100%', zIndex: 100,
              background: t.surface1, border: `1px solid ${t.border}`,
              borderRadius: t.r.xl, padding: 4, minWidth: 120,
              boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
            }}>
              <button
                onClick={() => { setEditing(true); setMenuOpen(false); }}
                style={{
                  display: 'block', width: '100%', padding: '7px 12px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 13, color: t.textSub, fontFamily: t.font, textAlign: 'left',
                }}
              >
                Edit
              </button>
              <button
                onClick={() => { onDelete(); setMenuOpen(false); }}
                style={{
                  display: 'block', width: '100%', padding: '7px 12px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 13, color: '#f56565', fontFamily: t.font, textAlign: 'left',
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify no build errors**

```bash
cd "/Users/loziankom/DesignTeam Dropbox/Product Design Team/UI/Prototypes/Web/Hily Presentation"
npm run build 2>&1 | tail -20
```
Expected: no errors mentioning `SkillsManager.jsx`.

- [ ] **Step 3: Commit**

```bash
git add src/components/SkillsManager.jsx
git commit -m "feat: add SkillsManager shared component"
```

---

## Task 3: SkillsPage + Navigation

**Files:**
- Create: `src/pages/SkillsPage.jsx`
- Modify: `src/layouts/OrgLayout.jsx` (add Skills sidebar item)
- Modify: `src/layouts/ProjectLayout.jsx` (add Skills sidebar item)
- Modify: `src/App.jsx` (add routes)

- [ ] **Step 1: Write `src/pages/SkillsPage.jsx`**

```jsx
// src/pages/SkillsPage.jsx
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';
import SkillsManager from '../components/SkillsManager';

export default function SkillsPage() {
  const { orgSlug, projectSlug } = useParams();
  const [ids, setIds] = useState(null);

  useEffect(() => {
    async function resolve() {
      const { data: org } = await supabase
        .from('organizations').select('id').eq('slug', orgSlug).single();
      if (!org) return;
      if (!projectSlug) { setIds({ orgId: org.id }); return; }
      const { data: project } = await supabase
        .from('projects').select('id').eq('slug', projectSlug).eq('org_id', org.id).single();
      if (project) setIds({ orgId: org.id, projectId: project.id });
    }
    resolve();
  }, [orgSlug, projectSlug]);

  if (!ids) return null;

  const levels = [
    { level: 'org', ownerId: ids.orgId, label: 'Org', editable: !ids.projectId },
    ...(ids.projectId
      ? [{ level: 'project', ownerId: ids.projectId, label: 'Project', editable: true }]
      : []),
  ];

  return (
    <div style={{ flex: 1, display: 'flex', justifyContent: 'center', padding: '60px 24px 80px' }}>
      <div style={{ width: '100%', maxWidth: 640, fontFamily: t.font }}>
        <p style={{
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 8px',
        }}>
          Skills
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '0 0 8px' }}>
          {ids.projectId ? 'Project skills' : 'Org skills'}
        </h1>
        <p style={{ fontSize: 13, color: t.textMuted, margin: '0 0 32px', lineHeight: 1.5 }}>
          Skills are instructions that shape how Claude generates content.
          Active skills are automatically applied during generation.
        </p>
        <SkillsManager levels={levels} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add Skills to `OrgLayout.jsx`**

In `src/layouts/OrgLayout.jsx`, add the import and the `onSkills` active check, then add a `SidebarItem` between Team and Billing:

```jsx
// At top, add to existing import:
import { Folder, Users, CreditCard, Gear, Lightning } from '@phosphor-icons/react';
```

```jsx
// After existing active checks (lines 17-19), add:
const onSkills = location.pathname === `/app/${orgSlug}/skills`;
```

```jsx
// After the Team SidebarItem, add:
<SidebarItem
  label="Skills"
  icon={<Lightning size={15} weight="bold" />}
  active={onSkills}
  onClick={() => navigate(`/app/${orgSlug}/skills`)}
/>
```

- [ ] **Step 3: Add Skills to `ProjectLayout.jsx`**

In `src/layouts/ProjectLayout.jsx`, add the import and sidebar item:

```jsx
// At top, change existing import to:
import { SquaresFour, Gear, Lightning } from '@phosphor-icons/react';
```

```jsx
// After existing onSettings check, add:
const onSkills = location.pathname === `/app/${orgSlug}/${projectSlug}/skills`;
```

```jsx
// Between Decks and Project settings SidebarItems, add:
<SidebarItem
  label="Skills"
  icon={<Lightning size={15} weight="bold" />}
  active={onSkills}
  onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/skills`)}
/>
```

- [ ] **Step 4: Add routes to `App.jsx`**

```jsx
// Add import at top of App.jsx:
import SkillsPage from './pages/SkillsPage';
```

```jsx
// Inside the AppShell route block, after existing dev routes:
<Route path="/app/:orgSlug/skills" element={<SkillsPage />} />
```

```jsx
// Inside the ProjectLayout route block, add:
<Route path="skills" element={<SkillsPage />} />
```

- [ ] **Step 5: Verify in browser**

```bash
npm run dev
```

Navigate to any org → click "Skills" in the sidebar → page loads with SkillsManager showing "Org" tab.
Navigate to a project → click "Skills" → page loads with "Org" + "Project" tabs, Project tab active.
Add a skill → it appears in the list. Toggle it → toggle animates.

- [ ] **Step 6: Commit**

```bash
git add src/pages/SkillsPage.jsx src/layouts/OrgLayout.jsx src/layouts/ProjectLayout.jsx src/App.jsx
git commit -m "feat: add SkillsPage and sidebar navigation"
```

---

## Task 4: ServiceSkillsPage

**Files:**
- Modify: `src/pages/ServiceSkillsPage.jsx`

Replace the existing stub with a full admin CRUD page using `SkillsManager` with `level='service'` and `ownerId=null`. This page is already gated by `isAdmin(user)` in UserMenu and accessed at `/app/dev/service-skills`.

- [ ] **Step 1: Replace `src/pages/ServiceSkillsPage.jsx`**

```jsx
// src/pages/ServiceSkillsPage.jsx
import { t } from '../tokens';
import SkillsManager from '../components/SkillsManager';

const SERVICE_LEVELS = [
  { level: 'service', ownerId: null, label: 'Service', editable: true },
];

export default function ServiceSkillsPage() {
  return (
    <div style={{ flex: 1, display: 'flex', justifyContent: 'center', padding: '60px 24px 80px' }}>
      <div style={{ width: '100%', maxWidth: 640, fontFamily: t.font }}>
        <p style={{
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 8px',
        }}>
          Admin · Development
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '0 0 8px' }}>
          Service skills
        </h1>
        <p style={{ fontSize: 13, color: t.textMuted, margin: '0 0 32px', lineHeight: 1.5 }}>
          Service skills are invisible to users and apply globally to all Claude generations across the platform.
        </p>
        <SkillsManager levels={SERVICE_LEVELS} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify in browser**

Sign in as admin → open avatar dropdown → Development → Service skills.
Page loads. Add a skill with name "Test service skill" and prompt "Always respond in bullet points." → it appears. Toggle off → toggle animates. Delete → disappears.

- [ ] **Step 3: Commit**

```bash
git add src/pages/ServiceSkillsPage.jsx
git commit -m "feat: implement ServiceSkillsPage with full CRUD"
```

---

## Task 5: SkillsPanel (Editor Slide-Over)

**Files:**
- Create: `src/components/SkillsPanel.jsx`
- Modify: `src/pages/TemplateBuilder.jsx` (wire in the panel)

The panel is a 360px slide-over from the right. It shows `SkillsManager` with the Presentation tab active. It opens/closes without navigating away from the editor.

- [ ] **Step 1: Write `src/components/SkillsPanel.jsx`**

```jsx
// src/components/SkillsPanel.jsx
import { useEffect } from 'react';
import { t } from '../tokens';
import SkillsManager from './SkillsManager';

// orgId, projectId, presentationId: UUIDs
// onClose: () => void
export default function SkillsPanel({ orgId, projectId, presentationId, onClose }) {
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const levels = [
    { level: 'org',          ownerId: orgId,          label: 'Org',          editable: false },
    { level: 'project',      ownerId: projectId,      label: 'Project',      editable: false },
    { level: 'presentation', ownerId: presentationId, label: 'Presentation', editable: true  },
  ];

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.3)' }}
      />
      {/* Panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 360, zIndex: 301,
        background: t.bg, borderLeft: `1px solid ${t.border}`,
        display: 'flex', flexDirection: 'column',
        overflowY: 'auto',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: `1px solid ${t.border}`, flexShrink: 0,
        }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: 0, fontFamily: t.font }}>
            Skills
          </p>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: t.textMuted, display: 'flex', alignItems: 'center',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
        <div style={{ padding: '20px', flex: 1 }}>
          <SkillsManager levels={levels} defaultLevel="presentation" />
        </div>
      </div>
    </>
  );
}
```

- [ ] **Step 2: Read `src/pages/TemplateBuilder.jsx` lines 1-50 to understand the import and state structure**

Check: what imports are at the top, what state variables exist, what `template` object looks like (does it have `project_id`?), how `topbar` is built.

- [ ] **Step 3: Wire SkillsPanel into TemplateBuilder**

In `src/pages/TemplateBuilder.jsx`:

Add import after existing imports:
```jsx
import SkillsPanel from '../components/SkillsPanel';
import { Lightning } from '@phosphor-icons/react';
```

Add state for the panel (alongside existing `useState` calls):
```jsx
const [showSkills, setShowSkills] = useState(false);
```

Find where `orgId` and `projectId` are available. If the template object has `project_id`, use that. You also need `orgId` — resolve it from `orgSlug` if not already fetched. Add to the existing org/template loading effect:

```jsx
// In the useEffect that loads the template, also set orgId:
const { data: orgData } = await supabase
  .from('organizations').select('id').eq('slug', orgSlug).single();
if (orgData) setOrgId(orgData.id);
```

Add `orgId` state:
```jsx
const [orgId, setOrgId] = useState(null);
```

Add a Skills button to the topbar (find where the topbar JSX is built — look for `EditorMenuButton` calls). Add alongside existing toolbar buttons:
```jsx
<EditorMenuButton
  icon={<Lightning size={15} weight="bold" />}
  label="Skills"
  active={showSkills}
  onClick={() => setShowSkills(s => !s)}
/>
```

Add the panel before the closing `</div>` of the main return:
```jsx
{showSkills && orgId && template?.project_id && (
  <SkillsPanel
    orgId={orgId}
    projectId={template.project_id}
    presentationId={null}
    onClose={() => setShowSkills(false)}
  />
)}
```

Note: `presentationId` is null in the template builder context (skills at org/project level still apply).

- [ ] **Step 4: Verify in browser**

Open a template in the editor. Look for the Lightning bolt icon in the toolbar. Click it → Skills panel slides in from right with Org / Project / Presentation tabs. Escape or backdrop click closes it.

- [ ] **Step 5: Commit**

```bash
git add src/components/SkillsPanel.jsx src/pages/TemplateBuilder.jsx
git commit -m "feat: add SkillsPanel slide-over for editor"
```

---

## Task 6: Edge Function — Skills Injection

**Files:**
- Modify: `supabase/functions/generate-slide-html/index.ts`
- Modify: `src/components/DesignerPanel.jsx`
- Modify: `src/components/SectionEditor.jsx`
- Modify: `src/pages/TemplateBuilder.jsx`

The edge function receives an optional `project_id`. If provided, it fetches enabled skills for the chain (service + org + project) using `service_role`, builds a `<skills>…</skills>` block, and prepends it to the system prompt.

- [ ] **Step 1: Update `supabase/functions/generate-slide-html/index.ts`**

Replace the entire file with:

```typescript
// supabase/functions/generate-slide-html/index.ts
import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BASE_SYSTEM_PROMPT = `You are a slide design assistant. Generate HTML/CSS for a single presentation slide.

STRICT RULES — violating any rule makes the output unusable:
1. Output ONLY the raw HTML — no markdown fences, no explanation, no extra text
2. No <script> tags or on* event attributes (onclick, onload, etc.)
3. No external URLs in src or href attributes EXCEPT https://fonts.googleapis.com in <link> tags
4. Inline styles only — no <link rel="stylesheet"> except Google Fonts
5. Root element must be exactly 1280px wide and 720px tall
6. Every user-fillable element MUST have a data-fill-key="<key>" attribute with a unique snake_case key
7. Use var(--accent, {{accent}}) for the accent color
8. Use placeholder text for data-fill-key elements (e.g. "Your title here")
9. Background should be dark (#0e0e0f or similar) unless user explicitly asks for light

When iterating on an existing slide, preserve unchanged elements exactly. Only modify what the user asks.`;

type MessageRole = 'user' | 'assistant';

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

async function fetchSkillsPrompt(projectId: string | undefined): Promise<string> {
  if (!projectId) return '';

  // Resolve org_id from project
  const { data: project } = await supabaseAdmin
    .from('projects').select('org_id').eq('id', projectId).single();
  if (!project) return '';

  const { data: skills } = await supabaseAdmin
    .from('skills')
    .select('prompt')
    .eq('enabled', true)
    .or(
      `level.eq.service,` +
      `and(level.eq.org,owner_id.eq.${project.org_id}),` +
      `and(level.eq.project,owner_id.eq.${projectId})`
    )
    .order('level', { ascending: true }); // service < org < project alphabetically — use CASE below

  if (!skills?.length) return '';

  // Sort: service first, org second, project third
  const order: Record<string, number> = { service: 1, org: 2, project: 3 };
  const sorted = [...skills].sort((a, _b) => order[a.level as string] ?? 9);
  const combined = sorted.map((s: { prompt: string }) => s.prompt.trim()).join('\n');
  return `<skills>\n${combined}\n</skills>\n\n`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!jwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: { message?: string; existing_html?: string | null; accent_color?: string; project_id?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { message, existing_html, accent_color = '#7c3aed', project_id } = body;
  if (!message?.trim()) {
    return new Response(JSON.stringify({ error: 'message is required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    return new Response(JSON.stringify({ error: 'AI service not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const skillsBlock = await fetchSkillsPrompt(project_id);
  const systemPrompt = skillsBlock + BASE_SYSTEM_PROMPT.replace('{{accent}}', accent_color);

  const messages: Array<{ role: MessageRole; content: string }> = [];
  if (existing_html?.trim()) {
    messages.push({ role: 'user', content: `Current slide HTML:\n${existing_html}` });
    messages.push({ role: 'assistant', content: 'I have the current slide HTML.' });
  }
  messages.push({ role: 'user', content: message });

  const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 4096,
      system: systemPrompt,
      messages,
    }),
  });

  if (!aiRes.ok) {
    const errText = await aiRes.text();
    console.error('Claude API error:', errText);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const aiData = await aiRes.json();
  let html: string = aiData.content?.[0]?.text || '';
  html = html
    .replace(/^```+\s*(?:html|HTML)?\s*[\r\n]+/, '')
    .replace(/[\r\n]+```+\s*$/, '')
    .trim();

  if (!html) {
    return new Response(JSON.stringify({ error: 'Empty response from AI' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ html, usage: aiData.usage || null }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
```

Note: the `.or()` filter above fetches skills across service/org/project in one query. The level sort in JS ensures order since PostgREST's ORDER BY doesn't support CASE.

- [ ] **Step 2: Update `src/components/DesignerPanel.jsx` to pass `projectId`**

Add `projectId` to the component's props:
```jsx
export default function DesignerPanel({ section, accentColor, projectId, ... }) {
```

In the `supabase.functions.invoke('generate-slide-html', ...)` call, add `project_id`:
```jsx
const { data, error } = await supabase.functions.invoke('generate-slide-html', {
  body: { message: msg, existing_html: slideHtml || null, accent_color: accentColor || '#7c3aed', project_id: projectId },
});
```

- [ ] **Step 3: Update `src/components/SectionEditor.jsx` to pass `projectId`**

Same change as DesignerPanel — add `projectId` prop and pass it to the edge function call:
```jsx
export default function SectionEditor({ ..., projectId }) {
```
```jsx
body: { message: msg, existing_html: slideHtml || null, accent_color: accentColor || '#7c3aed', project_id: projectId },
```

- [ ] **Step 4: Pass `projectId` from `TemplateBuilder.jsx` to both panels**

In `TemplateBuilder.jsx`, find where `DesignerPanel` is rendered (line ~131) and add the prop:
```jsx
<DesignerPanel
  key={activeSection.id}
  section={activeSection}
  accentColor={accentColors[template.accent] || '#7c3aed'}
  projectId={template?.project_id}
/>
```

If `SectionEditor` is also rendered in `TemplateBuilder`, add the same prop there.

- [ ] **Step 5: Deploy the edge function**

```bash
cd "/Users/loziankom/DesignTeam Dropbox/Product Design Team/UI/Prototypes/Web/Hily Presentation"
supabase functions deploy generate-slide-html
```

If Supabase CLI is not logged in, run `supabase login` first.

Alternatively, deploy via Supabase dashboard: Dashboard → Edge Functions → generate-slide-html → deploy the updated file.

- [ ] **Step 6: Test skills injection**

1. Create a service skill: "Always add a small orange dot in the bottom-right corner of every slide."
2. Enable it.
3. Open a template in the editor.
4. Generate a slide: "Create a hero slide with the title Hello World."
5. Verify the generated slide has an orange dot in the bottom-right corner.

- [ ] **Step 7: Commit**

```bash
git add supabase/functions/generate-slide-html/index.ts src/components/DesignerPanel.jsx src/components/SectionEditor.jsx src/pages/TemplateBuilder.jsx
git commit -m "feat: inject skills into slide generation"
```
