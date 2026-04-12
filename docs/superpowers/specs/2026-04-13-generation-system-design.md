# Generation System Design

## Overview

A system that lets designers create reusable presentation templates, publish them, and let teams fill in their sections — with AI generating slides from the inputs. Presentations can be created manually or auto-created on a schedule. Teams fill in their sections at any time (before, during, or after the live presentation) by clicking directly on slide elements.

---

## Roles

- **Designer** — creates and publishes templates (admin/copresenter role)
- **User/Team** — fills in sections of a presentation (any project member)

---

## Data Model

### New table: `presentations`

Represents a single instance of a template — a "real" presentation for a specific date/event.

```sql
CREATE TABLE presentations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id      UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  project_id       UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  source           TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'scheduled')),
  scheduled_for    TIMESTAMPTZ,          -- optional event date
  template_version INTEGER NOT NULL DEFAULT 1,  -- pins to template version at creation
  created_by       UUID REFERENCES presentation_users(id),
  created_at       TIMESTAMPTZ DEFAULT now()
);
```

No status field — presentations are always editable. `template_version` ensures updates to the template don't break existing presentations.

### New table: `template_schedules`

Recurrence config for auto-creating presentations from a template.

```sql
CREATE TABLE template_schedules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  rrule       TEXT NOT NULL,      -- iCal RRULE string, e.g. "FREQ=WEEKLY;BYDAY=MO"
  active      BOOLEAN NOT NULL DEFAULT true,
  next_run_at TIMESTAMPTZ,
  created_by  UUID REFERENCES presentation_users(id),
  created_at  TIMESTAMPTZ DEFAULT now()
);
```

### Modified: `templates`

```sql
ALTER TABLE templates ADD COLUMN status  TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published'));
ALTER TABLE templates ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
```

Publishing increments `version`. Users can only create presentations from `published` templates.

### Modified: `template_sections`

```sql
ALTER TABLE template_sections ADD COLUMN locked_elements JSONB NOT NULL DEFAULT '[]';
-- e.g. ["logo", "footer", "eyebrow"] — element keys users cannot edit
```

### Modified: `section_fills`

```sql
ALTER TABLE section_fills ADD COLUMN presentation_id UUID REFERENCES presentations(id) ON DELETE CASCADE;
```

Each fill now belongs to a specific presentation instance, not just a template section.

Section assignment is implicit: sections are not pre-assigned to specific teams. Any team can create a fill for any section, identifying themselves via the existing `team_name` text field. Multiple teams can fill the same section (each gets their own `section_fills` row). The viewer assembles all fills for a section in order of `fill.order_index`.

---

## Designer Flow — TemplateBuilder (3 tabs)

The existing TemplateBuilder gets three tabs:

### Tab 1: Slides (Slide Studio)

- List of slides in the template (sidebar left)
- Slide canvas in center — full visual preview
- AI prompt bar at bottom: describe a slide → AI generates it
- Right panel: list of elements per slide with lock toggles
  - 🔒 locked = users cannot edit this element
  - ✎ editable = users can click and edit
- Slides can be reordered via drag

### Tab 2: Sections (existing Section Builder, enhanced)

- Group slides into sections (drag slides into section buckets)
- Per section: define `fields_definition` (what to ask users), `ai_prompt`, `locked_elements`
- Section types: `static` (designer-defined, no user fill) or `dynamic` (users fill)

### Tab 3: Schedule

- Toggle to enable auto-creation
- RRULE picker (weekly/monthly/custom)
- Preview: "Next 3 presentations will be created on…"
- When enabled, sets `next_run_at` and saves `template_schedules` record

### Publish

- "Publish →" button in topbar (visible when `status === 'draft'` or "Republish" when published)
- On publish: sets `status = 'published'`, increments `version`
- Draft templates are invisible to regular users

---

## Presentations List — ProjectView

New **Presentations** tab alongside Decks and Templates in ProjectView.

Each card shows:
- Presentation name
- Template name
- Source badge: `auto` (green) or `manual` (blue)
- Progress bar: N / total sections filled
- `scheduled_for` date
- "Open →" button

Upcoming auto-scheduled presentations appear in the list (slightly dimmed) so teams can fill them early.

---

## Fill Experience — Viewer Layout

Route: `/app/:orgSlug/:projectSlug/presentations/:presentationId`

### Layout

Same structure as the current viewer:
- Left: slide thumbnails (with section separators). Green dot = section filled, grey = empty, purple = currently editing
- Center: slide canvas — renders the actual slide in its final visual form
- Right panel: section progress list + hint text for current section (`template_sections.ai_prompt` shown as user hint)

### Editing interaction

- By default, slides look exactly like the final presentation (no visible UI chrome)
- On hover over an editable element: subtle highlight ring appears
- On click: a small floating input panel opens anchored to the element (text field, image uploader, or URL input depending on `fields_definition[field].type`)
- Locked elements (`locked_elements` array): no hover highlight, click does nothing
- Changes auto-save to `section_fills.inputs` on blur/debounce

### AI generation

- When a team navigates away from a section (or clicks "Generate") → AI generates `section_fills.slides` using the section's `ai_prompt` + user inputs
- Generated slides appear in the thumbnails and canvas immediately
- AI toolbar floats below the slide: user can type "make the title shorter" or "add Q1 data" → AI updates only unlocked elements in the current slide

### Real-time

- Changes propagate via Liveblocks — other viewers of the same presentation see fills update live
- Works during a live presentation session (presenter sees teams filling in as they present)

---

## Assembly Model — Option B (Cached Sections)

- `section_fills.slides` stores the generated slides array per fill (already in schema)
- The presentation viewer assembles slides on-the-fly by reading all `section_fills` for the given `presentation_id`, ordered by `section.order_index` and `fill.order_index`
- Static sections contribute their designer-defined slides directly from the template
- When a fill changes → only that section's slides regenerate (AI call) → stored back to `section_fills.slides`
- No "finalize" step — assembly is always live from current fill state

---

## Scheduler (Auto-Creation)

A Supabase Edge Function or cron job:
1. Reads `template_schedules` where `active = true` and `next_run_at <= now()`
2. For each: creates a new `presentations` row with `source = 'scheduled'`, `scheduled_for = next_run_at`, `template_version = template.version`
3. Calculates and updates `next_run_at` using the RRULE
4. Optionally notifies project members (in-app or email)

---

## Phased Implementation

This system has four independent pieces. Suggested build order:

**Phase 1 — Presentations core**
- `presentations` table + RLS
- `section_fills.presentation_id` FK
- Presentations tab in ProjectView (list + create manually)
- Fill page: viewer layout + click-to-edit + auto-save

**Phase 2 — Designer publish + locks**
- `templates.status`, `templates.version`
- `template_sections.locked_elements`
- Publish button in TemplateBuilder
- Lock enforcement in fill page

**Phase 3 — Scheduler**
- `template_schedules` table
- Schedule tab in TemplateBuilder
- Cron/Edge Function for auto-creation

**Phase 4 — Slide Studio**
- AI slide generation tab in TemplateBuilder
- Element-level editing + lock assignment UI
