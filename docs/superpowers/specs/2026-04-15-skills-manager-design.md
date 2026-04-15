# Skills Manager — Implementation Design

**Goal:** A unified, hierarchical skills system that lets the app owner define global Claude instructions (service level) and lets users augment them at org, project, and presentation levels.

**Architecture:** Four-tier skill hierarchy with a single tab-based UI. Skills are text prompts injected into Claude's system prompt at generation time. Lower levels add to (not replace) higher levels.

**Tech stack:** React, Supabase (Postgres + RLS + Edge Functions), Claude Sonnet 4.6

---

## Skill Levels

```
service        ← app admin only, completely invisible to users
  └── org      ← org designer
        └── project      ← project designer
              └── presentation  ← presentation editor
```

At generation time all enabled skills across the chain are combined:

```
[service skills] + [org skills] + [project skills] + [presentation skills]
```

---

## Data Model

Single `skills` table:

```sql
CREATE TABLE skills (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  prompt      text NOT NULL,
  level       text NOT NULL CHECK (level IN ('service','org','project','presentation')),
  owner_id    uuid,             -- null for service; org_id / project_id / presentation_id otherwise
  enabled     boolean NOT NULL DEFAULT true,
  created_by  uuid REFERENCES auth.users,
  created_at  timestamptz DEFAULT now()
);
```

`owner_id` semantics:
- `level = 'service'` → `owner_id = null`
- `level = 'org'` → `owner_id = organizations.id`
- `level = 'project'` → `owner_id = projects.id`
- `level = 'presentation'` → `owner_id = presentations.id`

### RLS

- **service** — blocked entirely for `anon` and `authenticated` roles. Only accessible via `service_role` (Edge Functions). No SELECT, INSERT, UPDATE, DELETE for normal users.
- **org** — org members with `designer` role can SELECT/INSERT/UPDATE/DELETE where `owner_id` matches their org.
- **project** — project members with `designer` role can SELECT/INSERT/UPDATE/DELETE where `owner_id` matches their project.
- **presentation** — users who can edit the presentation can SELECT/INSERT/UPDATE/DELETE where `owner_id` matches the presentation.

---

## UI — Skills Manager

### Entry points

| From | Default tab | Presentation |
|------|-------------|--------------|
| Org sidebar item "Skills" | Org | Full page at `/app/:orgSlug/skills` |
| Project sidebar item "Skills" | Project | Full page at `/app/:orgSlug/:projectSlug/skills` |
| Editor toolbar icon | Presentation | Slide-over panel (no page navigation) |

### Tab structure

Users see only the tabs relevant to their context. Service tab is never shown.

```
Org | Project | Presentation
```

Opening from org sidebar: only Org tab shown.
Opening from project sidebar: Org tab (read-only inherited view) + Project tab active.
Opening from editor: Org + Project tabs (read-only inherited) + Presentation tab active.

### Skill list layout (per tab)

Each tab shows:
1. **Editable skills** — skills at this level. Toggle on/off, edit name+prompt via `···` menu, delete.
2. **"+ Add skill"** — opens inline form: name field + prompt textarea + Save.
3. **Inherited section** — skills from parent levels shown below a divider, read-only with toggles reflecting their enabled state. Cannot be edited or disabled from this level.

### Slide-over panel (editor)

Same component as the full page, constrained to Presentation tab only. Opens as a right-side panel without navigating away from the editor. Width: 360px.

---

## Generation Flow

Every Edge Function that calls Claude (`generate-slide-html`, `generate-fill-interface`) is updated to:

1. Receive `presentation_id` (already present in most calls).
2. Resolve the chain: `presentation → project_id → org_id`.
3. Using `service_role`, fetch all enabled skills:
   ```sql
   SELECT prompt FROM skills
   WHERE enabled = true
     AND (
       (level = 'service')
       OR (level = 'org'          AND owner_id = :org_id)
       OR (level = 'project'      AND owner_id = :project_id)
       OR (level = 'presentation' AND owner_id = :presentation_id)
     )
   ORDER BY
     CASE level
       WHEN 'service'      THEN 1
       WHEN 'org'          THEN 2
       WHEN 'project'      THEN 3
       WHEN 'presentation' THEN 4
     END;
   ```
4. If any skills are found, prepend to system prompt:
   ```
   <skills>
   {skill prompts joined by newline}
   </skills>
   ```
5. If no skills — system prompt unchanged (no empty `<skills>` block).

---

## Admin — Service Skills

Route: `/app/dev/service-skills`
Access: only when `user.email === import.meta.env.VITE_ADMIN_EMAIL`
Entry: Development submenu in the user avatar dropdown (already implemented)

The page is a simplified version of the Skills Manager showing only service-level skills. Full CRUD: add, toggle, edit prompt, delete. No inherited section (service is the top level).

---

## Navigation Changes

### Org sidebar (`OrgLayout.jsx`)
Add "Skills" item between Projects and Members:
```
Projects · Skills · Members · Billing · Settings
```
Routes to `/app/:orgSlug/skills`.

### Project sidebar (`ProjectLayout.jsx`)
Add "Skills" item:
```
Decks · Skills · Settings
```
Routes to `/app/:orgSlug/:projectSlug/skills`.

### Editor toolbar (`TemplateBuilder` / `PresentationFillPage`)
Add skills icon button that opens the slide-over panel.

---

## New Files

- `src/pages/SkillsPage.jsx` — full-page Skills Manager (org + project entry points)
- `src/components/SkillsPanel.jsx` — slide-over panel for editor entry point
- `src/components/SkillsManager.jsx` — shared tab-based UI used by both above
- `supabase/migrations/020_skills.sql` — table + RLS
- `supabase/functions/generate-slide-html/index.ts` — updated to inject skills
- `supabase/functions/generate-fill-interface/index.ts` — updated to inject skills

---

## What Is Out of Scope

- Skill dependencies or ordering within a level (prompts are concatenated as-is)
- Skill templates or a built-in library
- Per-skill model settings (temperature, etc.)
- Skill versioning or history
