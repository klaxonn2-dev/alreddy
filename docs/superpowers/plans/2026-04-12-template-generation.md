# Template Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a collaborative template system where a designer defines a structured template (sections + AI prompts), team members independently fill their sections, AI generates slides, and the final presentation auto-assembles.

**Architecture:** Three new DB tables (`templates` formal + `template_sections` + `section_fills`), three new pages (TemplateBuilder, TemplateFillPage, TemplatePreviewPage), one new edge function (`generate-section`). All scoped under `/app/:orgSlug/:projectSlug/templates/:templateSlug/`.

**Tech Stack:** React + Vite, Supabase (Postgres + Edge Functions), @dnd-kit/sortable for drag-and-drop, Claude Haiku via Anthropic API.

---

## File Map

**Create:**
- `supabase/migrations/010_templates.sql` — templates table + RLS
- `supabase/migrations/011_template_sections.sql` — template_sections table + RLS
- `supabase/migrations/012_section_fills.sql` — section_fills table + RLS
- `supabase/functions/generate-section/index.ts` — edge function
- `src/pages/TemplateBuilder.jsx` — designer editor
- `src/pages/TemplateFillPage.jsx` — team member fill form
- `src/pages/TemplatePreviewPage.jsx` — assembly + reorder

**Modify:**
- `src/App.jsx` — add 3 new routes
- `src/components/ProjectContent.jsx` — wire template card onClick to TemplateBuilder
- `src/pages/CreateTemplatePage.jsx` — redirect to TemplateBuilder after creation

---

## Task 1: DB Migration — templates table

**Files:**
- Create: `supabase/migrations/010_templates.sql`

- [ ] **Step 1: Write migration file**

```sql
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

CREATE POLICY IF NOT EXISTS "templates_select" ON templates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY IF NOT EXISTS "templates_insert" ON templates FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

CREATE POLICY IF NOT EXISTS "templates_update" ON templates FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

CREATE POLICY IF NOT EXISTS "templates_delete" ON templates FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM project_members pm
      WHERE pm.project_id = templates.project_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );
```

- [ ] **Step 2: Apply migration via Supabase MCP**

Use `mcp__supabase__apply_migration` with:
- `name`: `"010_templates"`
- `query`: the SQL above

Expected: no error. If "already exists" errors appear for policies, that's fine — add `DROP POLICY IF EXISTS` before each `CREATE POLICY` and re-run.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/010_templates.sql
git commit -m "feat: add formal templates migration with team_configs"
```

---

## Task 2: DB Migration — template_sections table

**Files:**
- Create: `supabase/migrations/011_template_sections.sql`

- [ ] **Step 1: Write migration file**

```sql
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

-- Helper: checks if auth.uid() is a member of the project that owns the template
CREATE POLICY IF NOT EXISTS "template_sections_select" ON template_sections FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM templates t
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE t.id = template_sections.template_id
        AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY IF NOT EXISTS "template_sections_insert" ON template_sections FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM templates t
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE t.id = template_sections.template_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

CREATE POLICY IF NOT EXISTS "template_sections_update" ON template_sections FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM templates t
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE t.id = template_sections.template_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );

CREATE POLICY IF NOT EXISTS "template_sections_delete" ON template_sections FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM templates t
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE t.id = template_sections.template_id
        AND pm.user_id = auth.uid()
        AND pm.role IN ('admin', 'copresenter')
    )
  );
```

- [ ] **Step 2: Apply migration via Supabase MCP**

Use `mcp__supabase__apply_migration` with name `"011_template_sections"`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/011_template_sections.sql
git commit -m "feat: add template_sections migration"
```

---

## Task 3: DB Migration — section_fills table

**Files:**
- Create: `supabase/migrations/012_section_fills.sql`

- [ ] **Step 1: Write migration file**

```sql
-- 012_section_fills.sql
-- A team's filled instance of a dynamic template section.
-- inputs: { [field_key]: value } matching the section's fields_definition
-- slides: generated slides array — same { type, data } shape as the slides table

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

CREATE POLICY IF NOT EXISTS "section_fills_select" ON section_fills FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
    )
  );

-- Any project member can create a fill
CREATE POLICY IF NOT EXISTS "section_fills_insert" ON section_fills FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
    )
  );

-- Own fill or project admin can update
CREATE POLICY IF NOT EXISTS "section_fills_update" ON section_fills FOR UPDATE
  USING (
    section_fills.created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );

CREATE POLICY IF NOT EXISTS "section_fills_delete" ON section_fills FOR DELETE
  USING (
    section_fills.created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM template_sections ts
      JOIN templates t ON t.id = ts.template_id
      JOIN project_members pm ON pm.project_id = t.project_id
      WHERE ts.id = section_fills.template_section_id
        AND pm.user_id = auth.uid()
        AND pm.role = 'admin'
    )
  );
```

- [ ] **Step 2: Apply migration via Supabase MCP**

Use `mcp__supabase__apply_migration` with name `"012_section_fills"`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/012_section_fills.sql
git commit -m "feat: add section_fills migration"
```

---

## Task 4: Install @dnd-kit

**Files:** `package.json` (modified by npm)

- [ ] **Step 1: Install packages**

```bash
npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
```

Expected output: `added N packages`.

- [ ] **Step 2: Commit**

```bash
git add package.json package-lock.json
git commit -m "feat: add @dnd-kit for drag-and-drop reordering"
```

---

## Task 5: Wiring — routes + navigation

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/components/ProjectContent.jsx`
- Modify: `src/pages/CreateTemplatePage.jsx`

- [ ] **Step 1: Add imports and routes to App.jsx**

Add imports at the top of `src/App.jsx` (after existing imports):
```jsx
import TemplateBuilder     from './pages/TemplateBuilder';
import TemplateFillPage    from './pages/TemplateFillPage';
import TemplatePreviewPage from './pages/TemplatePreviewPage';
```

Inside the `<Route path="/app/:orgSlug/:projectSlug" element={<ProjectLayout />}>` block, add after the existing routes:
```jsx
<Route path="templates/:templateSlug"          element={<TemplateBuilder />} />
<Route path="templates/:templateSlug/fill"     element={<TemplateFillPage />} />
<Route path="templates/:templateSlug/preview"  element={<TemplatePreviewPage />} />
```

- [ ] **Step 2: Update TemplateCard onClick in ProjectContent.jsx**

In `src/components/ProjectContent.jsx`, find:
```jsx
onClick={() => {/* template viewer — future step */}}
```
Replace with:
```jsx
onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${tmpl.slug}`)}
```

- [ ] **Step 3: Update CreateTemplatePage to redirect to TemplateBuilder**

In `src/pages/CreateTemplatePage.jsx`, find:
```jsx
navigate(`/app/${orgSlug}/${projectSlug}`);
```
Replace with:
```jsx
navigate(`/app/${orgSlug}/${projectSlug}/templates/${slug}`);
```

- [ ] **Step 4: Commit**

```bash
git add src/App.jsx src/components/ProjectContent.jsx src/pages/CreateTemplatePage.jsx
git commit -m "feat: wire template routes and navigation"
```

---

## Task 6: TemplateBuilder page

**Files:**
- Create: `src/pages/TemplateBuilder.jsx`

This page lets the designer: rename the template, manage teams, add/reorder/delete sections, and edit each section's fields and AI prompt.

- [ ] **Step 1: Create TemplateBuilder.jsx**

```jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, verticalListSortingStrategy, useSortable, arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors, accentBg } from '../tokens';

const ACCENTS = ['coral', 'lime', 'blue', 'violet', 'pink'];
const FIELD_TYPES = ['text', 'url', 'image'];

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function TemplateBuilder() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [template, setTemplate]   = useState(null);
  const [sections, setSections]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameVal, setNameVal]     = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [showTeams, setShowTeams] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor));

  // Fetch template + sections
  useEffect(() => {
    if (!orgSlug || !projectSlug || !templateSlug) return;
    supabase
      .from('templates')
      .select('id, name, slug, accent, team_configs, project_id, projects!inner(slug, organizations!inner(slug))')
      .eq('slug', templateSlug)
      .eq('projects.slug', projectSlug)
      .eq('projects.organizations.slug', orgSlug)
      .single()
      .then(({ data }) => {
        if (!data) { setLoading(false); return; }
        setTemplate(data);
        setNameVal(data.name);
        return supabase
          .from('template_sections')
          .select('id, order_index, name, type, fields_definition, ai_prompt')
          .eq('template_id', data.id)
          .order('order_index');
      })
      .then(res => {
        if (res?.data) setSections(res.data);
        setLoading(false);
      });
  }, [orgSlug, projectSlug, templateSlug]);

  // Rename template
  const saveName = async () => {
    const trimmed = nameVal.trim();
    if (!trimmed || trimmed === template.name) { setEditingName(false); return; }
    await supabase.from('templates').update({ name: trimmed }).eq('id', template.id);
    setTemplate(prev => ({ ...prev, name: trimmed }));
    setEditingName(false);
  };

  // Add section
  const addSection = async () => {
    const newSection = {
      template_id: template.id,
      order_index: sections.length,
      name: 'New section',
      type: 'dynamic',
      fields_definition: [],
      ai_prompt: '',
    };
    const { data } = await supabase.from('template_sections').insert(newSection).select().single();
    if (data) {
      setSections(prev => [...prev, data]);
      setExpandedId(data.id);
    }
  };

  // Delete section
  const deleteSection = async (id) => {
    await supabase.from('template_sections').delete().eq('id', id);
    setSections(prev => prev.filter(s => s.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  // Save section changes
  const saveSection = async (id, patch) => {
    await supabase.from('template_sections').update(patch).eq('id', id);
    setSections(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  };

  // Drag end — reorder sections
  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = sections.findIndex(s => s.id === active.id);
    const newIdx = sections.findIndex(s => s.id === over.id);
    const reordered = arrayMove(sections, oldIdx, newIdx);
    setSections(reordered);
    await Promise.all(
      reordered.map((s, i) =>
        supabase.from('template_sections').update({ order_index: i }).eq('id', s.id)
      )
    );
  };

  // Save team configs
  const saveTeamConfigs = async (configs) => {
    await supabase.from('templates').update({ team_configs: configs }).eq('id', template.id);
    setTemplate(prev => ({ ...prev, team_configs: configs }));
  };

  if (loading) return <Spinner />;
  if (!template) return (
    <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Template not found.</div>
  );

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 720, margin: '0 auto' }}>
      {/* Back */}
      <BackBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)} />

      {/* Template name */}
      <div style={{ marginBottom: 32 }}>
        {editingName ? (
          <input
            autoFocus
            value={nameVal}
            onChange={e => setNameVal(e.target.value)}
            onBlur={saveName}
            onKeyDown={e => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }}
            style={{
              background: 'transparent', border: 'none', borderBottom: `1px solid ${t.accent}`,
              fontSize: 24, fontWeight: 700, color: t.text, fontFamily: t.font,
              letterSpacing: '-0.03em', outline: 'none', width: '100%',
            }}
          />
        ) : (
          <h1
            onClick={() => setEditingName(true)}
            style={{
              fontSize: 24, fontWeight: 700, color: t.text, margin: 0,
              letterSpacing: '-0.03em', cursor: 'text',
            }}
            title="Click to rename"
          >
            {template.name}
          </h1>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <ActionBtn onClick={() => setShowTeams(v => !v)}>
            {showTeams ? 'Hide teams' : `Teams (${(template.team_configs || []).length})`}
          </ActionBtn>
          <ActionBtn
            primary
            onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/fill`)}
          >
            Open fill page →
          </ActionBtn>
        </div>
      </div>

      {/* Teams panel */}
      {showTeams && (
        <TeamsPanel
          configs={template.team_configs || []}
          onSave={saveTeamConfigs}
        />
      )}

      {/* Sections */}
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: t.textSub }}>
          Sections ({sections.length})
        </span>
        <ActionBtn primary onClick={addSection}>+ Add section</ActionBtn>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sections.map(s => s.id)} strategy={verticalListSortingStrategy}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sections.map(section => (
              <SortableSection
                key={section.id}
                section={section}
                expanded={expandedId === section.id}
                onToggle={() => setExpandedId(expandedId === section.id ? null : section.id)}
                onSave={(patch) => saveSection(section.id, patch)}
                onDelete={() => deleteSection(section.id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {sections.length === 0 && (
        <div style={{
          padding: '32px', textAlign: 'center',
          background: t.surface1, border: `1px dashed ${t.border}`,
          borderRadius: t.r['2xl'], color: t.textMuted, fontSize: 13,
        }}>
          No sections yet. Add your first section to get started.
        </div>
      )}
    </div>
  );
}

/* ── SortableSection ─────────────────────────────────────────── */
function SortableSection({ section, expanded, onToggle, onSave, onDelete }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: section.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const [localSection, setLocalSection] = useState(section);

  useEffect(() => { setLocalSection(section); }, [section]);

  const save = () => onSave({
    name:              localSection.name,
    type:              localSection.type,
    ai_prompt:         localSection.ai_prompt,
    fields_definition: localSection.fields_definition,
  });

  const addField = () => {
    setLocalSection(prev => ({
      ...prev,
      fields_definition: [
        ...prev.fields_definition,
        { key: `field_${Date.now()}`, label: 'New field', type: 'text', hint: '' },
      ],
    }));
  };

  const updateField = (index, patch) => {
    setLocalSection(prev => ({
      ...prev,
      fields_definition: prev.fields_definition.map((f, i) => i === index ? { ...f, ...patch } : f),
    }));
  };

  const removeField = (index) => {
    setLocalSection(prev => ({
      ...prev,
      fields_definition: prev.fields_definition.filter((_, i) => i !== index),
    }));
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], overflow: 'hidden',
      }}>
        {/* Header row */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '12px 16px', cursor: 'pointer',
        }}>
          {/* Drag handle */}
          <span
            {...attributes} {...listeners}
            style={{ color: t.textMuted, fontSize: 14, cursor: 'grab', userSelect: 'none', flexShrink: 0 }}
          >
            ⠿
          </span>

          <div style={{ flex: 1 }} onClick={onToggle}>
            <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{section.name}</span>
            <TypeBadge type={section.type} />
          </div>

          <button
            onClick={onDelete}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: t.textMuted, fontSize: 18, lineHeight: 1, padding: '0 4px',
              flexShrink: 0,
            }}
            title="Delete section"
          >
            ×
          </button>
        </div>

        {/* Expanded edit form */}
        {expanded && (
          <div style={{ padding: '0 16px 16px', borderTop: `1px solid ${t.border}`, paddingTop: 16 }}>
            <Field label="Section name">
              <Input
                value={localSection.name}
                onChange={v => setLocalSection(prev => ({ ...prev, name: v }))}
              />
            </Field>

            <Field label="Type">
              <div style={{ display: 'flex', gap: 8 }}>
                {['static', 'dynamic'].map(type => (
                  <TypeToggleBtn
                    key={type}
                    active={localSection.type === type}
                    onClick={() => setLocalSection(prev => ({ ...prev, type }))}
                  >
                    {type}
                  </TypeToggleBtn>
                ))}
              </div>
            </Field>

            {localSection.type === 'dynamic' && (
              <>
                <Field label="AI prompt">
                  <textarea
                    value={localSection.ai_prompt}
                    onChange={e => setLocalSection(prev => ({ ...prev, ai_prompt: e.target.value }))}
                    placeholder="Describe what slides should be generated from the inputs…"
                    rows={3}
                    style={{
                      width: '100%', background: t.surface2,
                      border: `1px solid ${t.border}`, borderRadius: t.r.md,
                      padding: '8px 10px', fontSize: 13, color: t.text,
                      fontFamily: t.font, resize: 'vertical', outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </Field>

                <Field label="Input fields">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {localSection.fields_definition.map((field, i) => (
                      <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <Input
                          value={field.label}
                          onChange={v => updateField(i, { label: v })}
                          placeholder="Field label"
                          style={{ flex: 2 }}
                        />
                        <select
                          value={field.type}
                          onChange={e => updateField(i, { type: e.target.value })}
                          style={{
                            flex: 1, background: t.surface2,
                            border: `1px solid ${t.border}`, borderRadius: t.r.md,
                            padding: '8px 6px', fontSize: 12, color: t.text,
                            fontFamily: t.font, outline: 'none',
                          }}
                        >
                          {FIELD_TYPES.map(ft => <option key={ft} value={ft}>{ft}</option>)}
                        </select>
                        <Input
                          value={field.hint}
                          onChange={v => updateField(i, { hint: v })}
                          placeholder="Hint (optional)"
                          style={{ flex: 2 }}
                        />
                        <button
                          onClick={() => removeField(i)}
                          style={{
                            background: 'none', border: 'none', cursor: 'pointer',
                            color: t.textMuted, fontSize: 16, padding: '0 4px',
                          }}
                        >×</button>
                      </div>
                    ))}
                    <ActionBtn onClick={addField}>+ Add field</ActionBtn>
                  </div>
                </Field>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
              <ActionBtn primary onClick={save}>Save section</ActionBtn>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── TeamsPanel ──────────────────────────────────────────────── */
function TeamsPanel({ configs, onSave }) {
  const [local, setLocal] = useState(configs);

  useEffect(() => { setLocal(configs); }, [configs]);

  const addTeam = () => setLocal(prev => [
    ...prev,
    { name: 'Team name', accent: 'coral', cover_url: '' },
  ]);

  const updateTeam = (i, patch) =>
    setLocal(prev => prev.map((c, idx) => idx === i ? { ...c, ...patch } : c));

  const removeTeam = (i) =>
    setLocal(prev => prev.filter((_, idx) => idx !== i));

  return (
    <div style={{
      marginBottom: 24, background: t.surface1,
      border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
      padding: '16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: t.text }}>Teams</span>
        <ActionBtn onClick={addTeam}>+ Add team</ActionBtn>
      </div>

      {local.length === 0 && (
        <p style={{ fontSize: 12, color: t.textMuted, margin: 0 }}>
          No teams defined. Team members will need to type their team name when filling sections.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {local.map((team, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Input
              value={team.name}
              onChange={v => updateTeam(i, { name: v })}
              placeholder="Team name"
              style={{ flex: 2 }}
            />
            <select
              value={team.accent}
              onChange={e => updateTeam(i, { accent: e.target.value })}
              style={{
                background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '8px 6px',
                fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none', flex: 1,
              }}
            >
              {ACCENTS.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <button
              onClick={() => removeTeam(i)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: t.textMuted, fontSize: 16 }}
            >×</button>
          </div>
        ))}
      </div>

      {local.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
          <ActionBtn primary onClick={() => onSave(local)}>Save teams</ActionBtn>
        </div>
      )}
    </div>
  );
}

/* ── Small reusable components ───────────────────────────────── */
function TypeBadge({ type }) {
  return (
    <span style={{
      marginLeft: 8, fontSize: 10, fontWeight: 600,
      padding: '2px 6px', borderRadius: t.r.sm,
      background: type === 'dynamic' ? t.accentDim : t.surface2,
      color: type === 'dynamic' ? t.accent : t.textMuted,
      textTransform: 'uppercase', letterSpacing: '0.06em',
    }}>
      {type}
    </span>
  );
}

function TypeToggleBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '6px 12px', borderRadius: t.r.md, fontSize: 12, fontWeight: 500,
        background: active ? t.accentDim : t.surface2,
        border: `1px solid ${active ? t.accent : t.border}`,
        color: active ? t.accent : t.textSub,
        cursor: 'pointer', fontFamily: t.font,
      }}
    >
      {children}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <span style={{ fontSize: 11, fontWeight: 500, color: t.textSub, display: 'block', marginBottom: 6 }}>
        {label}
      </span>
      {children}
    </div>
  );
}

function Input({ value, onChange, placeholder, style: extraStyle }) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        background: t.surface2, border: `1px solid ${t.border}`,
        borderRadius: t.r.md, padding: '8px 10px',
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
        width: '100%', boxSizing: 'border-box', ...extraStyle,
      }}
    />
  );
}

function ActionBtn({ onClick, primary, children }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '6px 12px', borderRadius: t.r.md,
        background: primary
          ? (hov ? t.accentHover : t.accent)
          : (hov ? t.surface2 : t.surface1),
        color: primary ? '#000' : t.textSub,
        border: primary ? 'none' : `1px solid ${hov ? t.borderHover : t.border}`,
        fontSize: 12, fontWeight: 500, fontFamily: t.font, cursor: 'pointer',
        transition: t.trans, whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms',
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  );
}

function Spinner() {
  return (
    <div style={{ padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}
```

- [ ] **Step 2: Smoke test manually**

Run `npm run dev`. Navigate to a template via project → template card. Verify:
- Template name shows, click to rename, Enter saves
- "Teams" panel opens, can add/edit/save teams
- "Add section" creates a section, expands inline
- Can toggle type between static/dynamic
- Dynamic section shows AI prompt + fields editor
- Can add/remove fields
- "Save section" persists changes on page reload
- Drag handle reorders sections (drag by ⠿ icon)

- [ ] **Step 3: Commit**

```bash
git add src/pages/TemplateBuilder.jsx
git commit -m "feat: add TemplateBuilder page"
```

---

## Task 7: TemplateFillPage

**Files:**
- Create: `src/pages/TemplateFillPage.jsx`

Team members see all sections with status, expand a section to fill it, and trigger generation.

- [ ] **Step 1: Create TemplateFillPage.jsx**

```jsx
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors } from '../tokens';

export default function TemplateFillPage() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [template, setTemplate]   = useState(null);
  const [sections, setSections]   = useState([]);
  const [fills, setFills]         = useState({});  // sectionId → fill record
  const [loading, setLoading]     = useState(true);
  const [expandedId, setExpandedId] = useState(null);

  const fetchData = useCallback(async () => {
    if (!orgSlug || !projectSlug || !templateSlug) return;

    const { data: tmpl } = await supabase
      .from('templates')
      .select('id, name, slug, team_configs, project_id, projects!inner(slug, organizations!inner(slug))')
      .eq('slug', templateSlug)
      .eq('projects.slug', projectSlug)
      .eq('projects.organizations.slug', orgSlug)
      .single();

    if (!tmpl) { setLoading(false); return; }
    setTemplate(tmpl);

    const { data: secs } = await supabase
      .from('template_sections')
      .select('id, order_index, name, type, fields_definition, ai_prompt')
      .eq('template_id', tmpl.id)
      .order('order_index');

    if (secs) setSections(secs);

    // Fetch all fills for these sections
    if (secs?.length) {
      const sectionIds = secs.map(s => s.id);
      const { data: fillRows } = await supabase
        .from('section_fills')
        .select('id, template_section_id, team_name, status, inputs, slides, order_index')
        .in('template_section_id', sectionIds);

      if (fillRows) {
        // Map by section_id (latest fill per section)
        const map = {};
        fillRows.forEach(f => { map[f.template_section_id] = f; });
        setFills(map);
      }
    }

    setLoading(false);
  }, [orgSlug, projectSlug, templateSlug]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const allReady = sections.length > 0 &&
    sections.filter(s => s.type === 'dynamic').every(s => fills[s.id]?.status === 'ready');

  if (loading) return <Spinner />;
  if (!template) return <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Not found.</div>;

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 720, margin: '0 auto' }}>
      <BackBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}`)} />

      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
            {template.name}
          </h1>
          <p style={{ fontSize: 13, color: t.textMuted, margin: '4px 0 0' }}>Fill in your section</p>
        </div>
        {allReady && (
          <button
            onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/preview`)}
            style={{
              padding: '9px 18px', background: t.accent, color: '#000',
              border: 'none', borderRadius: t.r.lg, fontSize: 13,
              fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
            }}
          >
            View assembled →
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sections.map(section => (
          <SectionFillRow
            key={section.id}
            section={section}
            fill={fills[section.id] || null}
            teamConfigs={template.team_configs || []}
            expanded={expandedId === section.id}
            onToggle={() => setExpandedId(expandedId === section.id ? null : section.id)}
            onFillUpdate={(fill) => setFills(prev => ({ ...prev, [section.id]: fill }))}
            user={user}
          />
        ))}
      </div>
    </div>
  );
}

/* ── SectionFillRow ──────────────────────────────────────────── */
function SectionFillRow({ section, fill, teamConfigs, expanded, onToggle, onFillUpdate, user }) {
  const [teamName, setTeamName]   = useState(fill?.team_name || '');
  const [inputs, setInputs]       = useState(fill?.inputs || {});
  const [generating, setGenerating] = useState(fill?.status === 'generating');
  const [error, setError]         = useState('');

  useEffect(() => {
    setTeamName(fill?.team_name || '');
    setInputs(fill?.inputs || {});
    setGenerating(fill?.status === 'generating');
  }, [fill]);

  // Poll for status when generating
  useEffect(() => {
    if (!generating || !fill?.id) return;
    const interval = setInterval(async () => {
      const { data } = await supabase
        .from('section_fills')
        .select('status, slides')
        .eq('id', fill.id)
        .single();
      if (data?.status === 'ready' || data?.status === 'draft') {
        clearInterval(interval);
        setGenerating(false);
        onFillUpdate({ ...fill, ...data });
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [generating, fill?.id]);

  const status = fill?.status || 'empty';

  const saveDraft = async () => {
    if (!teamName.trim()) return;
    let fillRecord = fill;
    if (!fillRecord) {
      const { data } = await supabase
        .from('section_fills')
        .insert({
          template_section_id: section.id,
          team_name: teamName.trim(),
          created_by: user.id,
          inputs,
          status: 'draft',
          order_index: 0,
        })
        .select()
        .single();
      fillRecord = data;
    } else {
      await supabase
        .from('section_fills')
        .update({ team_name: teamName.trim(), inputs, status: 'draft' })
        .eq('id', fillRecord.id);
      fillRecord = { ...fillRecord, team_name: teamName.trim(), inputs };
    }
    onFillUpdate(fillRecord);
    return fillRecord;
  };

  const generate = async () => {
    setError('');
    const fillRecord = await saveDraft();
    if (!fillRecord) return;

    // Set generating status
    await supabase.from('section_fills').update({ status: 'generating' }).eq('id', fillRecord.id);
    onFillUpdate({ ...fillRecord, status: 'generating' });
    setGenerating(true);

    const { error: fnErr } = await supabase.functions.invoke('generate-section', {
      body: { section_fill_id: fillRecord.id },
    });

    if (fnErr) {
      setGenerating(false);
      await supabase.from('section_fills').update({ status: 'draft' }).eq('id', fillRecord.id);
      onFillUpdate({ ...fillRecord, status: 'draft' });
      setError(fnErr.message || 'Generation failed');
    }
    // On success: polling will pick up status = 'ready'
  };

  if (section.type === 'static') {
    return (
      <div style={{
        padding: '14px 16px',
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{section.name}</span>
        <span style={{ fontSize: 11, color: t.textMuted, background: t.surface2, padding: '2px 8px', borderRadius: t.r.sm }}>
          static
        </span>
      </div>
    );
  }

  return (
    <div style={{
      background: t.surface1, border: `1px solid ${t.border}`,
      borderRadius: t.r['2xl'], overflow: 'hidden',
    }}>
      {/* Header */}
      <div
        onClick={onToggle}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 16px', cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{section.name}</span>
        <StatusBadge status={status} generating={generating} />
      </div>

      {/* Expanded fill form */}
      {expanded && (
        <div style={{ borderTop: `1px solid ${t.border}`, padding: '16px' }}>
          {/* Team select */}
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, fontWeight: 500, color: t.textSub, display: 'block', marginBottom: 6 }}>
              Your team
            </label>
            {teamConfigs.length > 0 ? (
              <select
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                style={{
                  width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.md, padding: '8px 10px',
                  fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
                }}
              >
                <option value="">Select team…</option>
                {teamConfigs.map((tc, i) => (
                  <option key={i} value={tc.name}>{tc.name}</option>
                ))}
              </select>
            ) : (
              <input
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                placeholder="Your team name"
                style={{
                  width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.md, padding: '8px 10px',
                  fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            )}
          </div>

          {/* Dynamic fields */}
          {section.fields_definition.map(field => (
            <div key={field.key} style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, fontWeight: 500, color: t.textSub, display: 'block', marginBottom: 6 }}>
                {field.label}
                {field.hint && <span style={{ color: t.textMuted, fontWeight: 400 }}> — {field.hint}</span>}
              </label>
              {field.type === 'text' ? (
                <textarea
                  value={inputs[field.key] || ''}
                  onChange={e => setInputs(prev => ({ ...prev, [field.key]: e.target.value }))}
                  rows={3}
                  style={{
                    width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                    borderRadius: t.r.md, padding: '8px 10px', fontSize: 13,
                    color: t.text, fontFamily: t.font, resize: 'vertical', outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              ) : (
                <input
                  type={field.type === 'url' || field.type === 'image' ? 'url' : 'text'}
                  value={inputs[field.key] || ''}
                  onChange={e => setInputs(prev => ({ ...prev, [field.key]: e.target.value }))}
                  placeholder={field.type === 'url' ? 'https://…' : 'https://image-url…'}
                  style={{
                    width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                    borderRadius: t.r.md, padding: '8px 10px', fontSize: 13,
                    color: t.text, fontFamily: t.font, outline: 'none', boxSizing: 'border-box',
                  }}
                />
              )}
            </div>
          ))}

          {error && <p style={{ fontSize: 12, color: '#f56565', margin: '0 0 10px' }}>{error}</p>}

          {/* Slides preview when ready */}
          {fill?.status === 'ready' && fill.slides?.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <p style={{ fontSize: 11, color: t.textMuted, margin: '0 0 6px' }}>
                Generated {fill.slides.length} slide{fill.slides.length !== 1 ? 's' : ''}
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {fill.slides.map((slide, i) => (
                  <div key={i} style={{
                    padding: '4px 8px', background: t.surface2,
                    border: `1px solid ${t.border}`, borderRadius: t.r.sm,
                    fontSize: 11, color: t.textSub,
                  }}>
                    {slide.type}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={generate}
              disabled={!teamName.trim() || generating}
              style={{
                padding: '8px 16px', background: (!teamName.trim() || generating) ? t.surface2 : t.accent,
                color: (!teamName.trim() || generating) ? t.textMuted : '#000',
                border: 'none', borderRadius: t.r.lg, fontSize: 13,
                fontWeight: 600, fontFamily: t.font,
                cursor: (!teamName.trim() || generating) ? 'default' : 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              {generating ? (
                <>
                  <InlineSpinner />
                  Generating…
                </>
              ) : fill?.status === 'ready' ? 'Regenerate' : 'Generate'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status, generating }) {
  const effective = generating ? 'generating' : status;
  const map = {
    empty:      { label: 'Empty',      bg: t.surface2,               color: t.textMuted },
    draft:      { label: 'Draft',      bg: 'rgba(255,193,64,0.1)',   color: '#ffc140'   },
    generating: { label: 'Generating', bg: 'rgba(90,168,245,0.1)',   color: '#5aa8f5'   },
    ready:      { label: 'Ready ✓',    bg: 'rgba(168,217,78,0.1)',   color: '#a8d94e'   },
  };
  const style = map[effective] || map.empty;
  return (
    <span style={{
      fontSize: 11, fontWeight: 600, padding: '2px 8px',
      borderRadius: t.r.sm, background: style.bg, color: style.color,
    }}>
      {style.label}
    </span>
  );
}

function InlineSpinner() {
  return (
    <>
      <style>{`@keyframes tfp-spin{to{transform:rotate(360deg)}}`}</style>
      <span style={{
        width: 10, height: 10, borderRadius: '50%',
        border: '1.5px solid rgba(0,0,0,0.2)', borderTopColor: '#000',
        display: 'inline-block', animation: 'tfp-spin 0.7s linear infinite',
      }} />
    </>
  );
}

function Spinner() {
  return (
    <div style={{ padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms',
      }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  );
}
```

- [ ] **Step 2: Smoke test manually**

With `npm run dev`, navigate to a template fill page. Verify:
- Static sections show as non-interactive rows
- Dynamic sections expand on click
- Team dropdown populates from template's team_configs (or free-text if none)
- Fields render correctly (textarea for text, input for url/image)
- "Generate" is disabled until team is selected
- After clicking Generate: status badge shows "Generating"
- After polling completes: status shows "Ready ✓" and slide types appear

(Note: generation requires the edge function from Task 8 to be deployed first. Until then, the badge will stay "Generating" — this is expected.)

- [ ] **Step 3: Commit**

```bash
git add src/pages/TemplateFillPage.jsx
git commit -m "feat: add TemplateFillPage with polling"
```

---

## Task 8: generate-section edge function

**Files:**
- Create: `supabase/functions/generate-section/index.ts`

Pattern mirrors `generate-slides/index.ts`. Accepts `section_fill_id`, builds prompt from section AI prompt + inputs + team config, calls Claude, stores slides array in `section_fills.slides`.

- [ ] **Step 1: Create the edge function**

```typescript
// supabase/functions/generate-section/index.ts
import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

const SLIDE_TYPES_DOC = `
Available slide types and data schemas:

"title" — Hero opening slide
  data: { "heading": string, "subtitle"?: string }

"section-divider-color" — Colored section break
  data: { "heading": string }

"section-divider-dark" — Dark section break with subheading
  data: { "heading": string, "subheading"?: string }

"what-why" — Problem/solution
  data: { "tag": string, "tag_color": "lime"|"pink"|"blue"|"violet"|"coral", "heading": string, "what": string, "why": string[] }

"results" — A/B test outcome
  data: { "heading": string, "subheading"?: string, "control": { "label": string, "value": string, "metric": string }, "treatment": { "label": string, "value": string, "metric": string, "delta": string, "outcome": "win"|"fail" }, "confidence"?: string }

"metric-grid" — Multiple metric comparisons
  data: { "heading": string, "outcome": "win"|"fail", "metrics": [{ "label": string, "control": string, "treatment": string, "delta": string }] }

"feature-intro" — Feature showcase
  data: { "tag": string, "tag_color": "lime"|"pink"|"blue"|"violet"|"coral", "heading": string, "description": string }

"feature-flow" — Step-by-step process
  data: { "heading": string, "steps": [{ "title": string, "description": string }] }

"before-after" — Before/after comparison
  data: { "heading": string, "before": { "label": string, "items": string[] }, "after": { "label": string, "items": string[] } }

"okr" — Objectives and key results
  data: { "heading": string, "items": [{ "title": string, "value": number (0–100), "status": "on-track"|"at-risk"|"behind" }] }

"chart" — Bar chart
  data: { "heading": string, "subheading"?: string, "chart_type": "bar", "data": [{ "label": string, "value": number, "highlight"?: boolean }] }

"plans" — Roadmap items
  data: { "heading": string, "items": [{ "title": string, "description": string, "status": "planned"|"in-progress" }] }

"team-grid" — Team members
  data: { "heading": string, "members": [{ "name": string, "role": string, "emoji": string }] }

"closing" — Thank-you ending slide
  data: { "heading"?: string, "subheading"?: string }
`;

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

  const { data: { user }, error: authErr } = await supabase.auth.getUser(jwt);
  if (authErr || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: { section_fill_id?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { section_fill_id } = body;
  if (!section_fill_id) {
    return new Response(JSON.stringify({ error: 'section_fill_id is required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Fetch fill + section + template in one join
  const { data: fill, error: fillErr } = await supabase
    .from('section_fills')
    .select(`
      id, inputs, team_name,
      template_sections!inner (
        ai_prompt, fields_definition,
        templates!inner (
          team_configs, project_id
        )
      )
    `)
    .eq('id', section_fill_id)
    .single();

  if (fillErr || !fill) {
    return new Response(JSON.stringify({ error: 'Section fill not found' }), {
      status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Verify the user is a member of the project
  const projectId = (fill.template_sections as any).templates.project_id;
  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', projectId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) {
    return new Response(JSON.stringify({ error: 'Not a member of this project' }), {
      status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const section = fill.template_sections as any;
  const teamConfigs: Array<{ name: string; accent: string; cover_url: string }> =
    section.templates.team_configs || [];
  const teamConfig = teamConfigs.find(tc => tc.name === fill.team_name) || { accent: 'coral' };
  const fieldsDefinition: Array<{ key: string; label: string; type: string }> =
    section.fields_definition || [];

  // Build user message from inputs
  const inputLines = fieldsDefinition
    .map((f: { key: string; label: string }) => {
      const val = (fill.inputs as Record<string, string>)[f.key] || '(not provided)';
      return `${f.label}: ${val}`;
    })
    .join('\n');

  const userMessage = `Team: ${fill.team_name}
Accent color: ${(teamConfig as any).accent}

Content to turn into slides:
${inputLines}

Generate slides for this team section.`;

  const systemPrompt = `You are a presentation slide generator for a team section of a larger presentation.

${section.ai_prompt || 'Generate professional slides that clearly present this team\'s information.'}

${SLIDE_TYPES_DOC}

Rules:
- Return ONLY a valid JSON array of slide objects — no markdown fences, no explanation
- Schema: [ { "type": "<slide_type>", "data": { ... } } ]
- Generate 2–6 slides that best represent the content provided
- Use specific data from the inputs — no placeholder text
- Start with a section-divider slide to introduce the team`;

  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!anthropicKey) {
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI service not configured' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!aiRes.ok) {
    const errText = await aiRes.text();
    console.error('Claude API error:', errText);
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI generation failed' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const aiData = await aiRes.json();
  const rawText: string = aiData.content?.[0]?.text || '';

  let slides: Array<{ type: string; data: unknown }>;
  try {
    slides = JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\[[\s\S]*\]/);
    if (!match) {
      await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
      return new Response(JSON.stringify({ error: 'Could not parse AI response as JSON' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    try {
      slides = JSON.parse(match[0]);
    } catch {
      await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
      return new Response(JSON.stringify({ error: 'Invalid JSON in AI response' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  if (!Array.isArray(slides) || slides.length === 0) {
    await supabase.from('section_fills').update({ status: 'draft' }).eq('id', section_fill_id);
    return new Response(JSON.stringify({ error: 'AI returned no slides' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { error: updateErr } = await supabase
    .from('section_fills')
    .update({ slides, status: 'ready' })
    .eq('id', section_fill_id);

  if (updateErr) {
    return new Response(JSON.stringify({ error: updateErr.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ slide_count: slides.length }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
```

- [ ] **Step 2: Deploy edge function via Supabase MCP**

Use `mcp__supabase__deploy_edge_function` with:
- `name`: `"generate-section"`
- `files`: the `index.ts` file content above

- [ ] **Step 3: Smoke test end-to-end**

On the fill page, fill in fields for a dynamic section with a team name and submit. Verify that:
- Status transitions from "Draft" → "Generating" → "Ready ✓"
- Slide type tags appear below the form
- Clicking "Regenerate" resets and re-runs

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/generate-section/index.ts
git commit -m "feat: add generate-section edge function"
```

---

## Task 9: TemplatePreviewPage

**Files:**
- Create: `src/pages/TemplatePreviewPage.jsx`

Shows all ready section fills in order, drag to reorder sections and slides, Assemble button creates a deck.

- [ ] **Step 1: Create TemplatePreviewPage.jsx**

```jsx
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, verticalListSortingStrategy, useSortable, arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors } from '../tokens';

function toSlug(s) {
  const base = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40);
  return `tmpl-${base}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function TemplatePreviewPage() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [template, setTemplate] = useState(null);
  const [fills, setFills]       = useState([]);  // sorted by order_index
  const [loading, setLoading]   = useState(true);
  const [assembling, setAssembling] = useState(false);
  const [error, setError]       = useState('');

  const sensors = useSensors(useSensor(PointerSensor));

  const fetchData = useCallback(async () => {
    if (!orgSlug || !projectSlug || !templateSlug) return;

    const { data: tmpl } = await supabase
      .from('templates')
      .select('id, name, slug, project_id, projects!inner(slug, organizations!inner(slug))')
      .eq('slug', templateSlug)
      .eq('projects.slug', projectSlug)
      .eq('projects.organizations.slug', orgSlug)
      .single();

    if (!tmpl) { setLoading(false); return; }
    setTemplate(tmpl);

    // Fetch fills with section names, only ready ones
    const { data } = await supabase
      .from('section_fills')
      .select(`
        id, team_name, status, slides, order_index,
        template_sections!inner ( name, order_index )
      `)
      .eq('template_sections.template_id', tmpl.id)
      .eq('status', 'ready')
      .order('order_index');

    if (data) {
      // Sort by section order_index as primary, fill order_index as secondary
      const sorted = [...data].sort((a, b) => {
        const secA = (a.template_sections as any).order_index;
        const secB = (b.template_sections as any).order_index;
        return secA !== secB ? secA - secB : a.order_index - b.order_index;
      });
      setFills(sorted);
    }
    setLoading(false);
  }, [orgSlug, projectSlug, templateSlug]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Reorder fills (drag)
  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = fills.findIndex(f => f.id === active.id);
    const newIdx = fills.findIndex(f => f.id === over.id);
    const reordered = arrayMove(fills, oldIdx, newIdx);
    setFills(reordered);
    await Promise.all(
      reordered.map((f, i) =>
        supabase.from('section_fills').update({ order_index: i }).eq('id', f.id)
      )
    );
  };

  // Reorder slides within a fill
  const reorderSlides = async (fillId, slides) => {
    setFills(prev => prev.map(f => f.id === fillId ? { ...f, slides } : f));
    await supabase.from('section_fills').update({ slides }).eq('id', fillId);
  };

  // Assemble → create deck
  const assemble = async () => {
    if (!fills.length || assembling) return;
    setAssembling(true);
    setError('');

    const allSlides = fills.flatMap(f => f.slides || []);
    const slug = toSlug(template.name);

    const { data: deckRow, error: deckErr } = await supabase
      .from('decks')
      .insert({
        slug,
        title: template.name,
        tagline: 'Assembled from template',
        accent: 'coral',
        project_id: template.project_id,
        owner_id: user.id,
        status: 'draft',
        date: new Date().toISOString().slice(0, 10),
      })
      .select('id, slug')
      .single();

    if (deckErr || !deckRow) {
      setError(deckErr?.message || 'Failed to create deck');
      setAssembling(false);
      return;
    }

    const slideRows = allSlides.map((s, i) => ({
      deck_id: deckRow.id,
      position: i,
      slide_type: s.type,
      data: s.data,
      created_by: user.id,
    }));

    const { error: slidesErr } = await supabase.from('slides').insert(slideRows);

    if (slidesErr) {
      setError(slidesErr.message);
      await supabase.from('decks').delete().eq('id', deckRow.id);
      setAssembling(false);
      return;
    }

    navigate(`/g/${deckRow.slug}`);
  };

  if (loading) return <Spinner />;
  if (!template) return <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Not found.</div>;

  const totalSlides = fills.reduce((n, f) => n + (f.slides?.length || 0), 0);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 760, margin: '0 auto' }}>
      <BackBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/fill`)} />

      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
            {template.name}
          </h1>
          <p style={{ fontSize: 13, color: t.textMuted, margin: '4px 0 0' }}>
            {fills.length} section{fills.length !== 1 ? 's' : ''} · {totalSlides} slides
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <button
            onClick={assemble}
            disabled={!fills.length || assembling}
            style={{
              padding: '9px 20px',
              background: (!fills.length || assembling) ? t.surface2 : t.accent,
              color: (!fills.length || assembling) ? t.textMuted : '#000',
              border: 'none', borderRadius: t.r.lg,
              fontSize: 13, fontWeight: 600, fontFamily: t.font,
              cursor: (!fills.length || assembling) ? 'default' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {assembling ? (
              <><InlineSpinner light />Assembling…</>
            ) : (
              <>Assemble deck ({totalSlides} slides)</>
            )}
          </button>
          {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
        </div>
      </div>

      {fills.length === 0 && (
        <div style={{
          padding: 40, textAlign: 'center',
          background: t.surface1, border: `1px dashed ${t.border}`,
          borderRadius: t.r['2xl'], color: t.textMuted, fontSize: 13,
        }}>
          No ready sections yet.{' '}
          <button
            onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/fill`)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: t.accent, fontSize: 13, fontFamily: t.font }}
          >
            Fill sections →
          </button>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={fills.map(f => f.id)} strategy={verticalListSortingStrategy}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {fills.map(fill => (
              <SortableFillBlock
                key={fill.id}
                fill={fill}
                onReorderSlides={(slides) => reorderSlides(fill.id, slides)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}

/* ── SortableFillBlock ───────────────────────────────────────── */
function SortableFillBlock({ fill, onReorderSlides }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: fill.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const sensors = useSensors(useSensor(PointerSensor));
  const slides = fill.slides || [];

  const handleSlidesDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = slides.findIndex((_, i) => `${fill.id}-${i}` === active.id);
    const newIdx = slides.findIndex((_, i) => `${fill.id}-${i}` === over.id);
    onReorderSlides(arrayMove(slides, oldIdx, newIdx));
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], overflow: 'hidden',
      }}>
        {/* Section header with drag handle */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '12px 16px', borderBottom: `1px solid ${t.border}`,
          background: t.surface2,
        }}>
          <span
            {...attributes} {...listeners}
            style={{ color: t.textMuted, fontSize: 14, cursor: 'grab', userSelect: 'none' }}
          >⠿</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: t.text, flex: 1 }}>
            {(fill.template_sections as any)?.name || 'Section'}
          </span>
          <span style={{ fontSize: 11, color: t.textMuted }}>{fill.team_name}</span>
          <span style={{ fontSize: 11, color: t.textMuted }}>
            {slides.length} slide{slides.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Slides list with inner DnD */}
        <div style={{ padding: '10px 12px' }}>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSlidesDragEnd}>
            <SortableContext
              items={slides.map((_, i) => `${fill.id}-${i}`)}
              strategy={verticalListSortingStrategy}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {slides.map((slide, i) => (
                  <SortableSlideRow key={`${fill.id}-${i}`} id={`${fill.id}-${i}`} slide={slide} index={i} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </div>
    </div>
  );
}

function SortableSlideRow({ id, slide, index }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '6px 8px', borderRadius: t.r.md,
        background: isDragging ? t.surface3 : 'transparent',
      }}
    >
      <span
        {...attributes} {...listeners}
        style={{ color: t.textMuted, fontSize: 12, cursor: 'grab', userSelect: 'none', flexShrink: 0 }}
      >⠿</span>
      <span style={{ fontSize: 11, color: t.textMuted, flexShrink: 0, width: 18 }}>{index + 1}</span>
      <span style={{
        fontSize: 11, padding: '2px 7px', borderRadius: t.r.sm,
        background: t.surface2, border: `1px solid ${t.border}`, color: t.textSub,
      }}>
        {slide.type}
      </span>
      {slide.data?.heading && (
        <span style={{ fontSize: 12, color: t.textSub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {slide.data.heading}
        </span>
      )}
    </div>
  );
}

function InlineSpinner({ light }) {
  return (
    <>
      <style>{`@keyframes tpp-spin{to{transform:rotate(360deg)}}`}</style>
      <span style={{
        width: 10, height: 10, borderRadius: '50%',
        border: `1.5px solid ${light ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)'}`,
        borderTopColor: light ? '#000' : '#fff',
        display: 'inline-block', animation: 'tpp-spin 0.7s linear infinite',
      }} />
    </>
  );
}

function Spinner() {
  return (
    <div style={{ padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms',
      }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  );
}
```

- [ ] **Step 2: Smoke test manually**

With generated section fills in the DB, navigate to the preview page. Verify:
- All ready fills appear with section names and team names
- Drag the ⠿ handle on a section card to reorder — refresh confirms persisted order
- Drag a slide row within a section to reorder — refresh confirms persisted order
- "Assemble deck" button creates a deck and navigates to `/g/:slug`

- [ ] **Step 3: Commit**

```bash
git add src/pages/TemplatePreviewPage.jsx
git commit -m "feat: add TemplatePreviewPage with drag reorder and assemble"
```

---

## Task 10: Deploy

- [ ] **Step 1: Push all commits to GitHub**

```bash
git push origin main
```

Vercel auto-deploys from the GitHub integration. Monitor at `vercel.com/dashboard`.

- [ ] **Step 2: Verify production**

Visit `https://alreddy.vercel.app`, open a project, create a template, go through the full flow:
1. Create template → lands on TemplateBuilder
2. Define teams + sections
3. Open fill page → fill a section → generate
4. Open preview → reorder → assemble
5. Verify assembled deck renders at `/g/:slug`
