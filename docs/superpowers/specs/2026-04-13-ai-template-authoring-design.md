# AI Template Authoring — Design Spec

**Goal:** Designer uses an AI chat interface to create slide layouts (sandboxed HTML/CSS) and fill interfaces for each template section. The fill interface is auto-generated from the slide's `data-fill-key` markers and then configured by the designer.

**Architecture:** Two Edge Functions (`generate-slide-html`, `generate-fill-interface`) support an AI chat panel in the TemplateBuilder. Slides are sandboxed HTML/CSS stored per section. Fill interface is a `fields_definition` JSON that maps directly to the slide's fillable slots.

**Tech Stack:** React, Supabase (Postgres + Edge Functions), Claude API (claude-sonnet), sandboxed `<iframe>`

---

## Roles

- **Designer** — creates and publishes templates (project admin/copresenter)

---

## Data Model

### Modified: `template_sections`

```sql
ALTER TABLE template_sections
  ADD COLUMN slide_html        TEXT,           -- AI-generated HTML/CSS for the slide
  ADD COLUMN locked_elements   JSONB NOT NULL DEFAULT '[]';
  -- locked_elements: ["title", "mockup_1"] — field keys users cannot edit after fill
```

`fields_definition` already exists as JSONB. Each entry gains two new keys:

```jsonb
[
  {
    "key":       "title",
    "label":     "Заголовок",
    "type":      "text",
    "fill_mode": "direct",
    "hint":      "До 80 символів"
  },
  {
    "key":       "bullets",
    "label":     "Що планували",
    "type":      "text",
    "fill_mode": "both",
    "ai_prompt": "Витягни список пунктів з розділу 'Що планували' (до 5 штук)"
  },
  {
    "key":       "mockup_1",
    "label":     "Мокап 1",
    "type":      "image",
    "fill_mode": "source"
  }
]
```

**`fill_mode` values:**
- `"direct"` — manager types/uploads manually only
- `"source"` — field is populated from Confluence or Figma only; no manual input
- `"both"` — source auto-fills the field, manager can edit the result

**`ai_prompt`** — on `fill_mode: "source" | "both"` text fields: tells Claude what to extract from the Confluence page. Image fields with `fill_mode: "source"` are populated from a Figma URL.

### Modified: `templates`

```sql
ALTER TABLE templates
  ADD COLUMN status  TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
```

Publishing increments `version`. Managers can only create presentations from `published` templates.

---

## Edge Functions

### `generate-slide-html`

**Trigger:** Designer sends a message in the AI chat panel (new slide or iteration).

**Input:**
```json
{
  "message":        "Слайд з 4 мокапами в сітці, темний фон, заголовок зверху",
  "existing_html":  "<div>...</div>" | null,
  "accent_color":   "#7c3aed"
}
```

**Process:**
1. Build system prompt that restricts output to HTML/CSS only:
   - No `<script>` tags
   - No external URLs in `src` or `href` (except `https://fonts.googleapis.com`)
   - Inline styles only (no `<link rel="stylesheet">` except Google Fonts)
   - Mark all user-fillable elements with `data-fill-key="<key>"` attribute
   - Use CSS variables for accent color: `var(--accent, #7c3aed)`
   - Slide dimensions: always 1280×720px (16:9)
2. Call Claude API with the system prompt + designer's message + existing HTML (for iterations)
3. Return generated HTML string

**Output:**
```json
{ "html": "<div class=\"slide\">...</div>" }
```

### `generate-fill-interface`

**Trigger:** Designer clicks "Generate fill interface" after the slide HTML is ready (or it fires automatically after slide generation).

**Input:**
```json
{ "html": "<div class=\"slide\">...</div>" }
```

**Process:**
1. Parse all `data-fill-key` attributes from the HTML
2. Infer field type from the element tag:
   - `<img>` → `type: "image"`
   - `<video>` → `type: "video"` (future)
   - All others → `type: "text"`
3. Infer `fill_mode` heuristic:
   - Image fields → `"source"` (expects Figma URL or upload)
   - Text fields → `"both"` (can come from Confluence or manual)
4. Generate label from key (snake_case → Title Case)
5. Return `fields_definition` array

**Output:**
```json
{
  "fields_definition": [
    { "key": "title",    "label": "Title",    "type": "text",  "fill_mode": "both"   },
    { "key": "mockup_1", "label": "Mockup 1", "type": "image", "fill_mode": "source" }
  ]
}
```

Designer adjusts labels, hints, ai_prompt, and fill_mode in the UI after generation.

---

## UI: TemplateBuilder Changes

The existing TemplateBuilder gets a redesigned section editor with three tabs:

### Tab 1: Slide Design (AI chat)

Layout: two-panel — left chat, right iframe preview.

- **Chat input** — designer types a description, sends
- **AI response** — shows `slide_html` streamed (or returned at once)
- **Preview iframe** — sandboxed iframe showing the rendered slide
- **Iteration** — designer can send follow-up messages ("add a fourth mockup", "make title bigger")
- **Slide HTML stored** to `template_sections.slide_html` on save

**Iframe sandbox attributes:**
```html
<iframe sandbox="" srcdoc={slideHtml} />
```
No permissions granted — no scripts, no same-origin access, no popups.

A CSP `<meta>` tag is injected into the HTML `<head>` before rendering:
```html
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; img-src * data:; font-src https://fonts.gstatic.com">
```
This is done in `injectFills()` before passing the HTML to `srcdoc`.

### Tab 2: Fill Interface

Auto-populated from `generate-fill-interface` after slide is created. Designer can:

- **Rename labels** — inline edit
- **Change fill_mode** — dropdown: direct / source / both
- **Add ai_prompt** — text field appears when fill_mode is "source" or "both" for text fields
- **Add hint** — optional helper text shown to manager
- **Reorder fields** — drag handles
- **Lock toggle** — per field; locked fields are added to `locked_elements`

### Tab 3: Publish

- Shows template name, section count, status (draft/published)
- **Publish button** — sets `status = 'published'`, increments `version`
- Once published: editing slide_html or fields_definition creates a new draft; existing presentations using the old version are unaffected (`template_version` pin)

---

## Slide Rendering

Slides are rendered by injecting fill values into `data-fill-key` slots at display time. No separate "render" step is needed — the HTML is always the designer's template with values swapped in.

**Injection logic (client-side, before passing to iframe `srcdoc`):**

```js
function injectFills(html, inputs) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  for (const [key, value] of Object.entries(inputs)) {
    const el = doc.querySelector(`[data-fill-key="${key}"]`);
    if (!el) continue;
    if (el.tagName === 'IMG') {
      el.src = value;
    } else {
      el.textContent = value;
    }
  }
  return doc.documentElement.outerHTML;
}
```

This runs in the fill page and the viewer. The iframe receives the final HTML with all values filled in.

---

## Security Constraints for AI-Generated HTML

The Claude system prompt for `generate-slide-html` enforces:

1. **No JavaScript** — output must not contain `<script>` tags or `on*` event attributes
2. **No external resources** — `src` and `href` attributes must be empty, `data:`, or `https://fonts.googleapis.com` for `<link>`
3. **Inline styles only** — no `<link rel="stylesheet">` except Google Fonts
4. **Fixed dimensions** — slide root element must be exactly `1280px × 720px`
5. **data-fill-key required** — every fillable element must have `data-fill-key`
6. **CSS variables for branding** — use `var(--accent)` for accent color so it can be overridden by project theme

The iframe `sandbox` attribute removes script execution even if the AI violates rule 1.

---

## Error Handling

- **generate-slide-html fails** — show error in chat: "Не вдалося згенерувати слайд. Спробуй ще раз."
- **generate-fill-interface finds no data-fill-key** — show warning: "Слайд не має fillable-слотів. Додай data-fill-key до елементів."
- **Publish with no sections** — disabled; requires at least one section with `slide_html` defined

---

## Out of Scope (future phases)

- Video field type
- Multi-slide sections (a section producing more than one slide)
- Live AI editing during presentation (Phase B)
- Animated transitions in slide HTML
