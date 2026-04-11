# Template Generation — Design Spec

**Date:** 2026-04-12  
**Status:** Approved

## Overview

A collaborative template system where a designer creates a structured template (ordered sections with AI prompts and input fields), team members independently fill their assigned sections, AI generates slides from the inputs, and the final presentation auto-assembles from all completed sections.

---

## Data Model

### Existing: `templates`
Already referenced in code but lacks a migration. Add formal migration:
- `id, project_id, name, slug, created_by, created_at`
- `team_configs` JSONB — array of `{ name, accent, cover_url }` defined at template level

### New: `template_sections`
Sections defined by the designer within a template:
- `id, template_id, order_index, name`
- `type` — `static` | `dynamic`
  - `static`: pre-filled by the designer (e.g. intro, closing)
  - `dynamic`: filled by a team member
- `fields_definition` JSONB — array of `{ key, label, type: text|url|image, hint }`
- `ai_prompt` — instruction for AI on how to generate slides from the inputs

### New: `section_fills`
A team's filled instance of a dynamic section:
- `id, template_section_id, team_name, created_by`
- `status` — `draft | generating | ready`
- `inputs` JSONB — `{ [field_key]: value }` matching the section's `fields_definition`
- `slides` JSONB — generated slides array (same shape as existing decks slides)
- `order_index` — allows reordering within the assembled presentation

---

## User Flows

### Designer — creating a template

1. Project → Templates → "New template"
2. Set template name
3. Define teams: name + accent color + cover image (global to the template)
4. Build section structure — add sections, drag to reorder:
   - Name the section
   - Choose type: `static` or `dynamic`
   - For `dynamic`: define input fields (label, type, hint) + write AI prompt
5. Publish — template becomes available for filling

### Team member — filling a section

1. Open the template fill page (link or via project)
2. See all sections with statuses (empty / generating / ready)
3. Open a dynamic section → select their team
4. Fill in fields:
   - Text input
   - Figma URL → system fetches preview automatically
   - Image upload
5. Click "Generate" → triggers `generate-section` edge function
6. Status goes `generating` → `ready`
7. Review slides, regenerate with different inputs if needed

### Assembly

1. "Preview" page shows all `ready` section fills in template order
2. Drag-and-drop to reorder sections
3. Drag-and-drop to reorder slides within a section
4. When all sections are `ready` → "Assemble" button creates the final deck

---

## Technical Architecture

### New Routes

```
/app/:orgSlug/:projectSlug/templates/:templateSlug           → TemplateBuilder
/app/:orgSlug/:projectSlug/templates/:templateSlug/fill      → TemplateFillPage
/app/:orgSlug/:projectSlug/templates/:templateSlug/preview   → TemplatePreviewPage
```

### New Pages

| Page | Responsibility |
|------|---------------|
| `TemplateBuilder` | Designer editor: section list with drag reorder, section form (fields + AI prompt), team management |
| `TemplateFillPage` | Section list with statuses, fill form for dynamic sections (inputs + generate button) |
| `TemplatePreviewPage` | Assembled view with drag reorder for sections and slides, Assemble button |

### Edge Functions

**`generate-section`**  
- Input: `section_fill_id`  
- Reads: `inputs`, `ai_prompt` from section, `team_config` (color, cover) from template  
- Calls Anthropic API to generate slides  
- Writes result to `section_fills.slides`, sets `status = 'ready'`  
- Pattern: same as existing `generate-slides`

**`fetch-figma-preview`** *(phase 2)*  
- Input: Figma URL  
- Calls Figma REST API to fetch node screenshot  
- Returns image URL for use as an input

### Out of Scope (this phase)

- Slide-level editor (regenerate only for now)
- Viewer changes (handled separately)
- Figma integration (added after core flow works)

---

## Implementation Order

1. DB migrations — `templates` (formal), `template_sections`, `section_fills`
2. `TemplateBuilder` — create template, manage teams, build section structure
3. `TemplateFillPage` — fill sections, trigger generation
4. `generate-section` edge function
5. `TemplatePreviewPage` — assembly, reorder, Assemble action
6. Figma preview integration
