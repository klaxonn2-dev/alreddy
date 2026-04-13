# Unified Slide Editor — Design Spec

**Goal:** Replace the current TemplateBuilder and PresentationFillPage with a unified viewer-style interface where the designer authors templates and the manager fills presentations — both through the same Keynote-style layout with AI chat as the primary interaction model.

**Architecture:** A shared `SlideEditorShell` component provides the layout (left filmstrip, center canvas, right panel slot). `DesignerPanel` and `ManagerPanel` plug into the slot — both using AI chat, but for different purposes: the designer generates slide HTML, the manager fills data slots.

**Tech Stack:** React, Supabase (Postgres + Edge Functions), Claude API (claude-sonnet-4-6), sandboxed `<iframe>`

---

## Roles

- **Designer** (project admin/copresenter) — authors template sections: generates slide HTML via AI chat, configures fill interface
- **Manager / Team member** — fills presentation sections: describes content in chat, AI maps it to `data-fill-key` slots

---

## Layout: SlideEditorShell

Keynote/Figma-style three-zone layout:

```
┌────────────────────────────────────────────────────┐
│  Topbar (name, badge, action button)               │
├──────┬──────────────────────────────┬──────────────┤
│      │                              │              │
│ Film │       Canvas (16:9)          │  Right Panel │
│strip │       sandboxed iframe       │  (slot)      │
│      │                              │              │
└──────┴──────────────────────────────┴──────────────┘
```

### Props

```jsx
<SlideEditorShell
  sections={Section[]}         // array of template_sections rows
  activeSectionId={string}
  onSectionChange={fn}         // (id) => void
  rightPanel={JSX}             // DesignerPanel or ManagerPanel
  onAddSection={fn}            // designer only; undefined hides "+" button
  topbar={JSX}                 // role-specific topbar content
/>
```

Shell has no knowledge of roles — only layout.

### Filmstrip

- Shows thumbnails for each section: static colored placeholder (not an iframe per thumb — too expensive); active section shows the live canvas, not a separate render
- Active section highlighted with purple border
- For designer: "+" button at bottom → creates a new empty section row in DB, adds placeholder thumb to filmstrip, activates it
- For manager: no "+" button; completed sections show a green "✓"
- Click on empty placeholder thumb → activates it; DesignerPanel AI chat opens ready for input

### Canvas

- Sandboxed `<iframe sandbox="" srcdoc={renderedHtml} />`
- `renderedHtml = injectFills(section.slide_html, currentInputs)`
- Updates live as the user types in chat or as AI returns fill values
- Shows empty state ("Опиши слайд у чаті →") when `slide_html` is null

### Topbar

**Designer:**
- "← Шаблони" back link
- Template name (editable inline)
- `draft` / `published` badge
- "Опублікувати" button (sets `status = 'published'`, increments `version`)

**Manager:**
- "← Презентації" back link
- Presentation name (read-only)
- `заповнення` badge
- Fill progress: "N / M готово" (sections with non-empty `inputs`)

---

## DesignerPanel

Right panel for `TemplateBuilder`. Two tabs:

### Tab 1: ✦ Дизайн (AI chat)

- Chat history for the active section (in-memory per session, not persisted to DB)
- Input: designer types a description → calls `generate-slide-html` Edge Function (existing)
- Response streams `slide_html` → saved to `template_sections.slide_html` → canvas updates
- After first successful generation, automatically switches to Tab 2 so designer reviews the generated fields
- Iteration: follow-up messages include `existing_html` for context

### Tab 2: ⊞ Поля (fill interface config)

- Auto-populated by `generate-fill-interface` after slide generation (existing Edge Function)
- Designer can: rename labels, change `fill_mode`, add `ai_prompt`, add hint, toggle lock
- Merge behavior: re-generating the slide preserves existing field customizations (existing logic from SectionEditor)
- Save: persists `fields_definition` and `locked_elements` to `template_sections`

**Tab state** persists per section (switching sections restores the last active tab for that section).

---

## ManagerPanel

Right panel for `PresentationFillPage`. No tabs.

### Chat interface

- Section title shown at top of panel
- AI opens with a greeting that names the required fields: "Секція 2: потрібен заголовок і список планів."
- Manager types or pastes content in natural language
- Calls new Edge Function `fill-from-chat`
- AI returns `{ inputs: { key: value } }` → `injectFills()` → canvas updates → auto-saved to `section_fills.inputs` (debounced 800ms)
- If AI cannot confidently map content to fields, it asks a clarifying question

### Fill progress

- Filmstrip thumb shows "✓" when `section_fills.inputs` is non-empty for that section
- Topbar shows "N / M готово"

---

## Edge Function: `fill-from-chat`

**Trigger:** Manager sends a message in ManagerPanel.

**Input:**
```json
{
  "message":           "Q2 2025: Roadmap. Плани: онбординг, A/B форма, оновлення профілю",
  "fields_definition": [...],
  "current_inputs":    { "title": "" },
  "section_title":     "Секція 2"
}
```

**Process:**
1. Build system prompt: given `fields_definition` (keys, labels, types, hints), extract values from the manager's message and map them to fill keys
2. Call Claude API (`claude-sonnet-4-6`)
3. Return extracted values as a JSON object

**Output:**
```json
{
  "inputs": {
    "title":   "Q2 2025: Roadmap",
    "bullets": "— Тест flow онбордингу\n— A/B нова форма реєстрації\n— Оновлення профілю"
  },
  "clarification": null
}
```

If AI needs more info: `{ "inputs": {}, "clarification": "Який заголовок потрібен?" }`

**Auth:** JWT presence check (same pattern as other Edge Functions).

---

## Files Changed

### New files

| File | Purpose |
|------|---------|
| `src/components/SlideEditorShell.jsx` | Layout: filmstrip + canvas + right-panel slot |
| `src/components/DesignerPanel.jsx` | Designer right panel (tabs: Дизайн / Поля) |
| `src/components/ManagerPanel.jsx` | Manager right panel (fill chat) |
| `supabase/functions/fill-from-chat/index.ts` | Edge Function: chat → fill inputs |

### Modified files

| File | Change |
|------|--------|
| `src/pages/TemplateBuilder.jsx` | Replace current layout with `SlideEditorShell + DesignerPanel` |
| `src/pages/PresentationFillPage.jsx` | Replace current layout with `SlideEditorShell + ManagerPanel` |

### Untouched

- `src/components/Viewer.jsx` — old viewer, not modified
- `src/components/ViewerPage.jsx` — old viewer page, not modified
- `src/components/GeneratedViewer.jsx` — generated viewer, not modified
- `src/components/SectionEditor.jsx` — code migrates to DesignerPanel; file stays as-is

---

## Database

No migrations needed. All required columns already exist:
- `template_sections.slide_html` — AI-generated slide HTML
- `template_sections.fields_definition` — fill interface config
- `template_sections.locked_elements` — locked field keys
- `templates.status`, `templates.version` — publish lifecycle
- `section_fills.inputs` — fill values keyed by `data-fill-key`

---

## Security

- Canvas iframe: `sandbox=""` (no scripts, no same-origin) + CSP meta injected by `injectFills()`
- `fill-from-chat`: fill keys validated against `fields_definition` before saving — no arbitrary key injection
- JWT required on `fill-from-chat` Edge Function

---

## Error Handling

- `generate-slide-html` fails → error shown in chat, designer can retry
- `fill-from-chat` fails → error shown in chat: "Не вдалося заповнити. Спробуй ще раз."
- `fill-from-chat` returns clarification → message shown as AI reply, manager responds
- Section with no `slide_html` → canvas shows empty state, AI chat open by default

---

## Out of Scope

- Confluence / Figma source integration (existing spec: `2026-04-13-ai-fill-generation-design.md`)
- Slack notifications and recurring presentations (same spec)
- Multi-slide sections
- Drag-to-reorder sections in filmstrip
