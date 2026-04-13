# AI Fill + Generation — Design Spec

**Goal:** Manager receives a Slack notification when a recurring presentation is auto-created, opens the fill page, and fills their section using Confluence (AI-extracted) and Figma (screenshot) sources. Fill values are injected into `data-fill-key` slots defined by the designer's slide template.

**Architecture:** Three Edge Functions handle external integrations. The fill page adapts its UI per field's `fill_mode`. Recurring presentations are created by a Supabase pg_cron job that also sends a Slack webhook. Fill values are always injected into the slide HTML at render time — no separate slide-generation AI step.

**Tech Stack:** React, Supabase (Postgres + Edge Functions + pg_cron + Storage), Claude API, Confluence REST API, Figma REST API, Slack Incoming Webhooks

---

## Roles

- **Manager / Team member** — fills in presentation sections (any project member)
- **Org admin** — configures Confluence + Figma + Slack integrations in org settings

---

## Data Model

### Modified: `section_fills`

```sql
ALTER TABLE section_fills
  ADD COLUMN confluence_url TEXT;  -- source URL used for extraction (nullable)
```

`inputs` (JSONB, already exists) stores all fill values keyed by `data-fill-key`:
```jsonb
{
  "title":    "Продуктовий тест Q2: Плани",
  "bullets":  "— Тест flow онбордингу\n— A/B нова форма",
  "mockup_1": "https://cdn.supabase.co/storage/v1/object/public/fills/img123.png",
  "mockup_2": "https://cdn.supabase.co/storage/v1/object/public/fills/img124.png"
}
```

`status` (TEXT, already exists): `'draft'` → `'extracting'` → `'ready'`

### New table: `org_integrations`

```sql
CREATE TABLE org_integrations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider        TEXT NOT NULL CHECK (provider IN ('confluence', 'figma', 'slack')),
  base_url        TEXT,              -- Confluence: https://company.atlassian.net
  encrypted_token TEXT NOT NULL,     -- API token, encrypted at rest
  created_by      UUID REFERENCES presentation_users(id),
  created_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, provider)
);
```

RLS: select/insert/update for org admins only.

The token is encrypted by the Edge Function before storing (AES-256 via Web Crypto, key stored in Supabase Vault). It is never returned to the client.

### New table: `template_schedules`

```sql
CREATE TABLE template_schedules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
  rrule       TEXT NOT NULL,   -- iCal RRULE, e.g. "FREQ=WEEKLY;BYDAY=MO"
  days_before INTEGER NOT NULL DEFAULT 3,  -- create presentation N days before event
  active      BOOLEAN NOT NULL DEFAULT true,
  next_run_at TIMESTAMPTZ,
  created_by  UUID REFERENCES presentation_users(id),
  created_at  TIMESTAMPTZ DEFAULT now()
);
```

---

## Edge Functions

### `extract-fields`

**Trigger:** Manager pastes a Confluence URL and clicks "Витягти".

**Input:**
```json
{
  "confluence_url":    "https://company.atlassian.net/wiki/spaces/PROD/pages/12345",
  "fields_definition": [...],
  "org_id":            "uuid"
}
```

**Process:**
1. Load `org_integrations` for provider `'confluence'` (decrypt token server-side)
2. Call Confluence REST API:
   `GET {base_url}/rest/api/content/{page_id}?expand=body.storage`
3. Convert Confluence storage format to plain text (strip HTML tags)
4. For each field with `fill_mode: "source" | "both"` and `type: "text"`:
   - Call Claude API with the field's `ai_prompt` + page text
   - Get extracted value
5. Return extracted values

**Output:**
```json
{
  "extracted": {
    "title":   "Продуктовий тест Q2: Плани",
    "bullets": "— Тест flow онбордингу (250 юзерів)\n— A/B нова форма реєстрації"
  }
}
```

**Error cases:**
- Confluence auth fails → `{ "error": "confluence_auth" }` — prompt admin to check integration settings
- Page not found → `{ "error": "page_not_found" }`
- Claude extraction fails → return partial results with `null` for failed fields

### `fetch-figma`

**Trigger:** Manager pastes a Figma URL into an image field with `fill_mode: "source" | "both"`.

**Input:**
```json
{
  "figma_url": "https://www.figma.com/design/abc123/Design?node-id=2:14",
  "org_id":    "uuid",
  "presentation_id": "uuid",
  "field_key":       "mockup_1"
}
```

**Process:**
1. Parse `fileKey` and `nodeId` from the Figma URL
2. Load `org_integrations` for provider `'figma'` (decrypt token)
3. Call Figma REST API:
   `GET https://api.figma.com/v1/images/{fileKey}?ids={nodeId}&format=png&scale=2`
4. Download PNG from the returned URL
5. Upload to Supabase Storage bucket `fills` with path `{presentation_id}/{field_key}.png`
6. Return public URL

**Output:**
```json
{ "url": "https://cdn.supabase.co/storage/v1/object/public/fills/uuid/2-14.png" }
```

**Fallback:** If org has no Figma integration, the field accepts a direct image upload (multipart/form-data to a separate `upload-image` Edge Function that stores to the same bucket).

### `create-scheduled-presentations` (Edge Function + Supabase Cron)

**Trigger:** Runs daily at 08:00 UTC via Supabase Cron (Dashboard → Edge Functions → Schedule). Not pg_cron — Supabase Cron calls this Edge Function on schedule.

**Process:**
1. Find all active `template_schedules` where `next_run_at <= now() + days_before days`
2. For each schedule:
   a. Create a `presentations` row (`source: 'scheduled'`, `scheduled_for: next_run_at`)
   b. Send Slack notification to the project's Slack channel (via `org_integrations` for provider `'slack'`)
   c. Advance `next_run_at` per RRULE (use `rrule` npm package to compute next occurrence)
3. Notification message format:
   ```
   *Alreddy* · {template_name}
   Презентація {name} заплановна на {date}.
   Заповніть свою секцію: {alreddy_url}/presentations/{id}
   ```

---

## Fill Page: Updated UX

### Per-field rendering based on `fill_mode`

| fill_mode | type  | What the manager sees                                                 |
|-----------|-------|-----------------------------------------------------------------------|
| direct    | text  | Textarea, editable                                                    |
| direct    | image | "Завантажити зображення" button + drag-drop                           |
| source    | text  | Read-only after extraction; no manual editing                         |
| source    | image | Figma URL input + "Fetch" button; OR upload fallback                  |
| both      | text  | Confluence extraction fills it; textarea remains editable             |
| both      | image | Figma URL input + editable result                                     |

### Confluence URL input

Appears at the **top of the section** when any field has `fill_mode: "source" | "both"`.

States:
1. **Empty** — placeholder "Вставте Confluence URL…"
2. **Extracting** — spinner, fields show "Витягується…"
3. **Done** — green "✓ Витягнуто" badge; fields show extracted values
4. **Error** — inline error message, retry button

### Slide preview

The slide preview (center column) updates live as fields are filled. `injectFills(slide_html, inputs)` runs on every input change and re-renders the sandboxed iframe.

### Save behavior

- Auto-save debounced 800ms (existing pattern) — saves `inputs` to `section_fills`
- `confluence_url` saved alongside `inputs` on extraction
- Image URLs (from Figma fetch or upload) saved to `inputs[key]` as Storage public URLs

### Locked fields

Fields in `template_sections.locked_elements` are rendered as read-only in the fill page:
- No hover highlight
- No click-to-edit
- Shows a lock icon next to the label

---

## Org Settings: Integrations Page

New settings tab "Інтеграції" in `ProjectSettings` (or a new `OrgSettings` page).

For each provider (Confluence, Figma, Slack):
- **Connected** state: shows base_url, "Відключити" button
- **Not connected** state: form with base_url + API token fields, "Підключити" button

On connect:
1. Client sends base_url + token to Edge Function `save-integration`
2. Edge Function encrypts token, inserts into `org_integrations`
3. Token never stored in client or returned in API responses

---

## Slack Notification Setup

Org admin provides a Slack Incoming Webhook URL (from Slack app settings) in the Integrations page. Stored in `org_integrations` with `provider: 'slack'`. The pg_cron job calls this webhook URL directly (no Slack OAuth needed).

---

## Error Handling

- **No Confluence integration** — "Адмін має налаштувати Confluence в Налаштуваннях організації"
- **No Figma integration** — show upload fallback silently (no error)
- **Figma node not found** — "Не вдалося знайти фрейм. Перевір посилання."
- **Slack webhook fails** — log to Supabase, retry once; do not block presentation creation
- **pg_cron fails** — presentation is not created; retried next daily run

---

## Out of Scope (future phases)

- Live AI editing during presentation (Phase B)
- Jira / Notion as additional sources (Phase C+)
- Multi-language extraction
- Per-presentation Slack channel (currently: one webhook per org)
