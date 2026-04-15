# Slide Chat UI Redesign — Design Spec

## Goal

Redesign the AI chat panel in `DesignerPanel` and `SectionEditor` to feel like a best-in-class AI product: real streaming, polished message thread, smooth animations, and persistent history.

## Decisions Summary

| Topic | Decision |
|---|---|
| Paradigm | Chat-first (ChatGPT/Claude style) |
| Streaming | Real token-by-token via SSE |
| Slide preview update | Skeleton shimmer while generating, iframe updates after full HTML |
| History | Saved to Supabase, passed as context, sliding window (last 20 msgs) |
| Quick actions | None — clean empty state only |
| Animations | Throughout (catalog below) |

---

## Architecture

### 1. Shared component: `SlideChat`

Extract the chat UI into `src/components/SlideChat.jsx`. Both `DesignerPanel` and `SectionEditor` render it.

```
SlideChat
  props:
    sectionId: uuid          ← section.id (both components use template_sections rows)
    existingHtml: string
    accentColor: string
    projectId: uuid
    orgId: uuid
    onHtmlUpdate: (html) => void       ← called when stream completes with full HTML
    onStreamingChange: (bool) => void  ← caller shows/hides skeleton over slide preview
```

`DesignerPanel` and `SectionEditor` import `SlideChat` and pass `section.id` as `sectionId`.

### 2. Edge function: streaming

`generate-slide-html` updated to return an SSE stream instead of JSON.

- Uses Anthropic's `stream: true` option
- Returns `Content-Type: text/event-stream`
- Emits `data: {"type":"delta","text":"..."}` per token
- Emits `data: {"type":"done","html":"...","usage":{...}}` at the end (full assembled HTML)
- Frontend reads via `fetch` + `ReadableStream`, NOT `supabase.functions.invoke` (which buffers)

### 3. DB: `slide_chat_messages`

```sql
CREATE TABLE slide_chat_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id uuid NOT NULL REFERENCES template_sections(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('user','assistant')),
  content    text NOT NULL,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX ON slide_chat_messages (section_id, created_at);
ALTER TABLE slide_chat_messages ENABLE ROW LEVEL SECURITY;
```

RLS: project members of the section's project can SELECT/INSERT/DELETE. Edge function uses service role key for reads/writes to avoid complex joins.

### 4. Sliding window

On each request:
1. Load last 20 messages for `section_id` from DB (ordered by `created_at ASC`)
2. Pass them as `messages` array to Anthropic (user/assistant pairs, before the new message)
3. After successful stream: insert the new user message + assembled assistant message to DB
4. If DB row count for that `section_id` exceeds 30, delete the oldest to keep it bounded

---

## UI States

### Empty state
- Centered in the message area
- AI orb (42px circle, `linear-gradient(135deg, #f06840, #d45830)`) with radial glow `box-shadow: 0 0 28px rgba(240,104,64,.25)`
- Personalized greeting: `Привіт, {user.name}` — 14px, weight 600, `t.textSub`
- Subtitle: "Опиши слайд або скажи що змінити — я зроблю все інше" — 11px, `t.textMuted`, centered
- Orb animates: glow pulses from 0.15 to 0.35 opacity, 2s ease-in-out infinite

### Streaming state
1. User message appears instantly (optimistic)
2. AI row appears with three pulsing dots (500ms before text starts)
3. Dots are replaced by streaming text character-by-character with blinking cursor
4. Input textarea disabled, send button disabled with opacity 0.4
5. Slide preview shows skeleton shimmer

### Done state
- AI bubble completes, cursor disappears
- Success badge fades in below last message: green checkmark + "Слайд оновлено"
- Slide preview: skeleton fades out, iframe fades in with new HTML
- Input re-enabled, auto-focused

### Error state
- Red-tinted AI bubble: "Не вдалося згенерувати. Спробуй ще раз."
- Send button re-enabled immediately

---

## Input Area

```
┌─────────────────────────────────────┐
│ textarea (auto-grow 1→4 rows)       │
│                                     │
│ ↵ відправити · shift+↵ рядок  [▲]  │
└─────────────────────────────────────┘
```

- Container: `background: t.surface2`, `border: 1.5px solid t.border`, `border-radius: t.r.xl (12px)`
- On focus: border transitions to `rgba(240,104,64, 0.35)` + subtle `box-shadow: 0 0 0 3px rgba(240,104,64,.08)`
- Textarea: auto-grows from 1 line to max 4 lines via `onInput` height adjustment, then scrolls
- Send button: 28×28px circle, `background: t.accent`, icon arrow-up SVG
- Send button disabled: `background: t.surface3`, icon color `t.textMuted`
- Hint line: `↵ відправити · shift+↵ рядок` — 10px, `t.textMuted`, only visible when textarea is focused

---

## Message Bubbles

**User bubble:**
- Align right
- `background: rgba(240,104,64, 0.13)`, `color: t.accent`
- `border-radius: 12px 12px 3px 12px`
- Max-width 85%, padding 8px 11px, font-size 12px

**AI bubble:**
- Align left, preceded by 22px orb avatar
- `background: t.surface2`, `color: t.text`
- `border-radius: 3px 12px 12px 12px`
- Timestamp in bottom-right of bubble: 10px, `t.textMuted`
- Max-width 85%, padding 8px 11px, font-size 12px

**Success badge (not a bubble):**
- Centered between messages
- `background: rgba(74,222,128,.07)`, `border: 1px solid rgba(74,222,128,.12)`
- `border-radius: 8px`, padding 6px 10px
- Checkmark SVG + "Слайд оновлено", 11px, `color: #4ade80`

---

## Animations Catalog

| Element | Animation | Duration / Easing |
|---|---|---|
| New message enter | `translateY(8px) opacity(0)` → rest | 200ms `cubic-bezier(0.23,1,0.32,1)` |
| Streaming dots | scale(0.8)+opacity(0.25) → scale(1)+opacity(1), staggered 0.2s | 1.2s ease-in-out infinite |
| Streaming cursor | opacity 1↔0 blink | 0.8s step-end infinite |
| Empty state orb glow | box-shadow opacity 0.15 → 0.35 | 2s ease-in-out infinite alternate |
| Send button press | scale(0.95) | 100ms ease-out |
| Input focus ring | border-color + box-shadow | 150ms ease |
| Success badge | `translateY(6px) opacity(0)` → rest | 200ms ease-out, delay 150ms |
| Tab active underline | CSS `transform: scaleX()` or position transition | 150ms ease |
| Skeleton shimmer | `translateX(-100% → 100%)` gradient sweep | 1.5s linear infinite |
| Slide iframe appear | `opacity: 0 → 1` | 250ms `cubic-bezier(0.23,1,0.32,1)` |
| Chat clear confirmation | fade overlay | 150ms ease |

All `@keyframes` defined in component. No external animation library needed.

---

## History UX

- Below the last message, when history exists: small centered note in `t.textMuted` (10px): `"N повідомлень · очистити"`
- "Очистити" is a plain text link — clicking shows inline confirmation: `"Видалити всі N? Так / Ні"`
- Clear deletes DB rows and resets to empty state with orb animation

---

## Files

| File | Action |
|---|---|
| `supabase/migrations/022_slide_chat_history.sql` | Create `slide_chat_messages` table + index + RLS |
| `supabase/functions/generate-slide-html/index.ts` | Rewrite to stream SSE |
| `src/components/SlideChat.jsx` | New shared chat component |
| `src/components/DesignerPanel.jsx` | Replace inline chat with `<SlideChat>` |
| `src/components/SectionEditor.jsx` | Replace inline chat with `<SlideChat>` |

`DesignerPanel` and `SectionEditor` keep their existing tab system, save logic, and fields tab unchanged. Only the "design" tab's chat area is replaced.

---

## What Does NOT Change

- Fields tab (`⊞ Поля`) — untouched
- Auto-generate fill interface after slide update — still happens, triggered from `SlideChat` via `onHtmlUpdate` callback
- Save button and save status — unchanged
- `accentColor`, `orgId`, `projectId` props — still passed through
- Token usage logging — still fires from edge function response

---

## Out of Scope

- Streaming the fill-interface generation (separate edge function, not worth complexity now)
- Markdown rendering in AI bubbles (plain text only for now)
- Image/file attachments in chat
- Multi-turn undo/redo of slide history
