# AI Template Authoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Designer can vibe-code slide HTML via AI chat in TemplateBuilder, auto-generate a fill interface from `data-fill-key` markers, configure per-field fill_mode and locks, then publish the template.

**Architecture:** Two new Edge Functions (`generate-slide-html`, `generate-fill-interface`) called from a new `SectionEditor` component. Slide HTML stored in `template_sections.slide_html`. Fill values injected into `data-fill-key` slots by a shared `injectFills` utility rendered in a sandboxed iframe.

**Tech Stack:** React, Supabase Edge Functions (Deno), Claude API (`claude-sonnet-4-6` via direct fetch), inline styles + `t` tokens, sandboxed `<iframe>`

---

## File Structure

| File | Action | Responsibility |
|------|--------|----------------|
| `supabase/migrations/017_template_authoring.sql` | Create | Add `slide_html`, `locked_elements` to `template_sections`; `status`, `version` to `templates` |
| `supabase/functions/generate-slide-html/index.ts` | Create | Edge Function: designer message → Claude → sandboxed HTML/CSS |
| `supabase/functions/generate-fill-interface/index.ts` | Create | Edge Function: parse `data-fill-key` from HTML → `fields_definition` JSON |
| `src/lib/injectFills.js` | Create | Inject fill inputs into HTML slots + prepend CSP meta tag |
| `src/components/SectionEditor.jsx` | Create | AI chat tab + Fill Interface config tab for a single section |
| `src/pages/TemplateBuilder.jsx` | Modify | Replace inline section editor with `SectionEditor`; add Publish button |
| `src/components/ProjectContent.jsx` | Modify | Filter `NewPresentationModal` to show only published templates |

---

### Task 1: DB Migration

**Files:**
- Create: `supabase/migrations/017_template_authoring.sql`

- [ ] **Step 1: Create migration file**

```sql
-- supabase/migrations/017_template_authoring.sql

-- Add slide_html and locked_elements to template_sections
ALTER TABLE template_sections
  ADD COLUMN IF NOT EXISTS slide_html      TEXT,
  ADD COLUMN IF NOT EXISTS locked_elements JSONB NOT NULL DEFAULT '[]';

-- Add status and version to templates
ALTER TABLE templates
  ADD COLUMN IF NOT EXISTS status  TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
```

- [ ] **Step 2: Apply migration via Supabase MCP**

```
mcp__supabase__apply_migration  name="017_template_authoring"  sql=<contents of file above>
```

- [ ] **Step 3: Verify columns exist**

```
mcp__supabase__execute_sql  query="SELECT column_name, data_type FROM information_schema.columns WHERE table_name IN ('template_sections','templates') AND column_name IN ('slide_html','locked_elements','status','version') ORDER BY table_name, column_name;"
```

Expected: 4 rows — `locked_elements` (jsonb), `slide_html` (text), `status` (text), `version` (integer).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/017_template_authoring.sql
git commit -m "feat: add slide_html, locked_elements, status, version columns"
```

---

### Task 2: `generate-slide-html` Edge Function

**Files:**
- Create: `supabase/functions/generate-slide-html/index.ts`

- [ ] **Step 1: Create the Edge Function**

```typescript
// supabase/functions/generate-slide-html/index.ts

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SYSTEM_PROMPT = `You are a slide design assistant. Generate HTML/CSS for a single presentation slide.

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

  let body: { message?: string; existing_html?: string | null; accent_color?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { message, existing_html, accent_color = '#7c3aed' } = body;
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

  const messages: Array<{ role: string; content: string }> = [];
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
      system: SYSTEM_PROMPT.replace('{{accent}}', accent_color),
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

  // Strip markdown fences if Claude disobeyed rule 1
  html = html.replace(/^```(?:html)?\n?/, '').replace(/\n?```$/, '').trim();

  if (!html) {
    return new Response(JSON.stringify({ error: 'Empty response from AI' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ html }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
```

- [ ] **Step 2: Deploy Edge Function**

```bash
npx supabase functions deploy generate-slide-html
```

- [ ] **Step 3: Verify — get a session token and test**

In the browser console while logged into Alreddy, run:
```js
const { data } = await supabase.functions.invoke('generate-slide-html', {
  body: { message: 'Simple slide with a title and subtitle', accent_color: '#7c3aed' }
});
console.log(data);
```

Expected: `{ html: "<!DOCTYPE html>..." }` with `data-fill-key` attributes present.

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/generate-slide-html/index.ts
git commit -m "feat: add generate-slide-html edge function"
```

---

### Task 3: `generate-fill-interface` Edge Function

**Files:**
- Create: `supabase/functions/generate-fill-interface/index.ts`

- [ ] **Step 1: Create the Edge Function**

```typescript
// supabase/functions/generate-fill-interface/index.ts

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function snakeToTitle(key: string): string {
  return key
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  let body: { html?: string };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { html } = body;
  if (!html?.trim()) {
    return new Response(JSON.stringify({ error: 'html is required' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Extract all data-fill-key attributes with their element tag names via regex
  // Matches: <tagname ...data-fill-key="key"...> or <tagname ...data-fill-key='key'...>
  const pattern = /<(\w+)[^>]*\sdata-fill-key=["']([^"']+)["'][^>]*>/gi;
  const fields: Array<{
    key: string;
    label: string;
    type: 'text' | 'image';
    fill_mode: 'direct' | 'source' | 'both';
  }> = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const key = match[2];
    if (seen.has(key)) continue;
    seen.add(key);

    const type: 'text' | 'image' = tag === 'img' ? 'image' : 'text';
    fields.push({
      key,
      label: snakeToTitle(key),
      type,
      fill_mode: type === 'image' ? 'source' : 'both',
    });
  }

  return new Response(JSON.stringify({ fields_definition: fields }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
```

- [ ] **Step 2: Deploy Edge Function**

```bash
npx supabase functions deploy generate-fill-interface
```

- [ ] **Step 3: Verify**

In the browser console:
```js
const html = `<div style="width:1280px;height:720px">
  <h1 data-fill-key="title">Title</h1>
  <p data-fill-key="subtitle">Sub</p>
  <img data-fill-key="mockup_1" src="">
</div>`;
const { data } = await supabase.functions.invoke('generate-fill-interface', { body: { html } });
console.log(data.fields_definition);
```

Expected:
```json
[
  {"key":"title","label":"Title","type":"text","fill_mode":"both"},
  {"key":"subtitle","label":"Subtitle","type":"text","fill_mode":"both"},
  {"key":"mockup_1","label":"Mockup 1","type":"image","fill_mode":"source"}
]
```

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/generate-fill-interface/index.ts
git commit -m "feat: add generate-fill-interface edge function"
```

---

### Task 4: `injectFills` Utility

**Files:**
- Create: `src/lib/injectFills.js`

- [ ] **Step 1: Create the utility**

```javascript
// src/lib/injectFills.js

const CSP_CONTENT =
  "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; img-src * data:; font-src https://fonts.gstatic.com";

/**
 * Injects fill values into data-fill-key slots in the slide HTML.
 * Also prepends a CSP <meta> tag into <head> if not already present.
 *
 * @param {string} slideHtml  — raw HTML string from template_sections.slide_html
 * @param {Object} inputs     — { [fieldKey]: value } from section_fills.inputs
 * @returns {string}          — HTML string ready for iframe srcdoc
 */
export function injectFills(slideHtml, inputs = {}) {
  if (!slideHtml) return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(slideHtml, 'text/html');

  // Prepend CSP meta to <head>
  if (!doc.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
    const meta = doc.createElement('meta');
    meta.setAttribute('http-equiv', 'Content-Security-Policy');
    meta.setAttribute('content', CSP_CONTENT);
    doc.head.prepend(meta);
  }

  // Inject fill values into data-fill-key slots
  for (const [key, value] of Object.entries(inputs)) {
    if (!value) continue;
    const el = doc.querySelector(`[data-fill-key="${key}"]`);
    if (!el) continue;
    if (el.tagName === 'IMG') {
      el.setAttribute('src', value);
    } else {
      el.textContent = value;
    }
  }

  return doc.documentElement.outerHTML;
}
```

- [ ] **Step 2: Verify in browser console**

```js
import { injectFills } from '/src/lib/injectFills.js';
const html = '<html><head></head><body style="width:1280px;height:720px"><h1 data-fill-key="title">Placeholder</h1><img data-fill-key="img" src=""></body></html>';
const result = injectFills(html, { title: 'Hello World', img: 'https://example.com/x.png' });
console.log(result.includes('Hello World')); // true
console.log(result.includes('Content-Security-Policy')); // true
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/injectFills.js
git commit -m "feat: add injectFills utility with CSP meta injection"
```

---

### Task 5: `SectionEditor` Component

**Files:**
- Create: `src/components/SectionEditor.jsx`

This component replaces the inline editor inside `SortableSection`. It has two tabs: **Design** (AI chat + iframe preview) and **Fill Interface** (field configuration).

- [ ] **Step 1: Create SectionEditor.jsx**

```jsx
// src/components/SectionEditor.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';
import { injectFills } from '../lib/injectFills';

const FILL_MODES = ['direct', 'source', 'both'];

export default function SectionEditor({ section, accentColor, onSaved }) {
  const [tab, setTab]               = useState('design');
  const [chatInput, setChatInput]   = useState('');
  const [messages, setMessages]     = useState([]); // [{role,content}]
  const [slideHtml, setSlideHtml]   = useState(section.slide_html || '');
  const [fieldsDef, setFieldsDef]   = useState(section.fields_definition || []);
  const [locked, setLocked]         = useState(section.locked_elements || []);
  const [busy, setBusy]             = useState(false);
  const [saveStatus, setSaveStatus] = useState(''); // '' | 'saving' | 'saved'
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Design tab: call generate-slide-html ──────────────────────────
  const handleSend = async () => {
    const msg = chatInput.trim();
    if (!msg || busy) return;
    setBusy(true);
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', content: msg }]);

    const { data, error } = await supabase.functions.invoke('generate-slide-html', {
      body: { message: msg, existing_html: slideHtml || null, accent_color: accentColor || '#7c3aed' },
    });

    if (error || !data?.html) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Не вдалося згенерувати слайд. Спробуй ще раз.' }]);
      setBusy(false);
      return;
    }

    setSlideHtml(data.html);
    setMessages(prev => [...prev, { role: 'assistant', content: '✓ Слайд оновлено' }]);

    // Auto-generate fill interface from new HTML
    const { data: ifData } = await supabase.functions.invoke('generate-fill-interface', {
      body: { html: data.html },
    });
    if (ifData?.fields_definition) {
      setFieldsDef(ifData.fields_definition);
    }

    setBusy(false);
  };

  // ── Save slide HTML ───────────────────────────────────────────────
  const saveSlide = async () => {
    setSaveStatus('saving');
    await supabase.from('template_sections')
      .update({ slide_html: slideHtml })
      .eq('id', section.id);
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus(''), 2000);
    onSaved?.();
  };

  // ── Save fill interface ───────────────────────────────────────────
  const saveInterface = async () => {
    setSaveStatus('saving');
    await supabase.from('template_sections')
      .update({ fields_definition: fieldsDef, locked_elements: locked })
      .eq('id', section.id);
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus(''), 2000);
    onSaved?.();
  };

  // ── Field helpers ─────────────────────────────────────────────────
  const updateField = (idx, patch) => {
    setFieldsDef(prev => prev.map((f, i) => i === idx ? { ...f, ...patch } : f));
  };
  const toggleLock = (key) => {
    setLocked(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };

  const iframeSrc = slideHtml ? injectFills(slideHtml, {}) : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${t.border}`, marginBottom: 16 }}>
        {['design', 'interface'].map(tabId => (
          <button key={tabId} onClick={() => setTab(tabId)} style={{
            padding: '8px 16px', background: 'none', border: 'none',
            borderBottom: tab === tabId ? `2px solid ${t.accent}` : '2px solid transparent',
            color: tab === tabId ? t.text : t.textMuted,
            fontSize: 12, fontWeight: 600, fontFamily: t.font,
            cursor: 'pointer', marginBottom: -1,
          }}>
            {tabId === 'design' ? '✦ Дизайн слайда' : '⊞ Fill-інтерфейс'}
          </button>
        ))}
        {saveStatus && (
          <span style={{ marginLeft: 'auto', fontSize: 11, color: saveStatus === 'saved' ? '#4ade80' : t.textMuted, alignSelf: 'center', paddingRight: 4 }}>
            {saveStatus === 'saving' ? 'Збереження…' : '✓ Збережено'}
          </span>
        )}
      </div>

      {/* ── DESIGN TAB ── */}
      {tab === 'design' && (
        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 12 }}>

          {/* Chat panel */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{
              flex: 1, minHeight: 200, maxHeight: 320,
              overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8,
              padding: '4px 0',
            }}>
              {messages.length === 0 && (
                <p style={{ fontSize: 11, color: t.textMuted, margin: 0, lineHeight: 1.6 }}>
                  Опишіть слайд — AI згенерує HTML/CSS.<br/>
                  Наприклад: "Слайд з 4 мокапами в сітці 2×2, темний фон, заголовок зверху"
                </p>
              )}
              {messages.map((m, i) => (
                <div key={i} style={{
                  padding: '6px 10px', borderRadius: t.r.lg,
                  background: m.role === 'user' ? t.accentDim : t.surface2,
                  fontSize: 12, color: m.role === 'user' ? t.accent : t.textSub,
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '90%',
                }}>
                  {m.content}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <textarea
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                placeholder="Опишіть слайд…"
                rows={3}
                style={{
                  flex: 1, resize: 'none',
                  background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.md, padding: '8px 10px',
                  fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={handleSend} disabled={!chatInput.trim() || busy} style={{
                flex: 1, padding: '8px',
                background: busy || !chatInput.trim() ? t.surface3 : t.accent,
                color: busy || !chatInput.trim() ? t.textMuted : t.btnPrimaryText,
                border: 'none', borderRadius: t.r.md,
                fontSize: 12, fontWeight: 600, fontFamily: t.font,
                cursor: busy || !chatInput.trim() ? 'default' : 'pointer',
              }}>
                {busy ? 'Генерація…' : '→ Відправити'}
              </button>
              {slideHtml && (
                <button onClick={saveSlide} style={{
                  padding: '8px 12px',
                  background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.md, fontSize: 12, color: t.textSub,
                  fontFamily: t.font, cursor: 'pointer',
                }}>
                  Зберегти
                </button>
              )}
            </div>
            {!slideHtml && (
              <p style={{ fontSize: 10, color: t.textMuted, margin: 0 }}>
                Fill-інтерфейс автоматично генерується після слайда.
              </p>
            )}
          </div>

          {/* Iframe preview */}
          <div style={{
            background: '#090910', borderRadius: t.r.lg,
            border: `1px solid ${t.border}`,
            overflow: 'hidden', aspectRatio: '16/9',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {iframeSrc ? (
              <iframe
                sandbox=""
                srcDoc={iframeSrc}
                style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
                title="Slide preview"
              />
            ) : (
              <p style={{ fontSize: 11, color: t.textMuted }}>Прев'ю з'явиться після генерації</p>
            )}
          </div>
        </div>
      )}

      {/* ── FILL INTERFACE TAB ── */}
      {tab === 'interface' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {fieldsDef.length === 0 ? (
            <p style={{ fontSize: 12, color: t.textMuted }}>
              Спочатку згенеруйте слайд на вкладці "Дизайн" — поля з'являться автоматично.
            </p>
          ) : (
            fieldsDef.map((field, idx) => {
              const isLocked = locked.includes(field.key);
              return (
                <div key={field.key} style={{
                  background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.lg, padding: '12px 14px',
                  display: 'flex', flexDirection: 'column', gap: 8,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 10, fontFamily: 'monospace', color: t.accent, minWidth: 80 }}>
                      {field.key}
                    </span>
                    <span style={{ fontSize: 9, color: t.textMuted, background: t.surface3, padding: '2px 5px', borderRadius: 3 }}>
                      {field.type}
                    </span>

                    {/* Label */}
                    <input
                      value={field.label}
                      onChange={e => updateField(idx, { label: e.target.value })}
                      style={{
                        flex: 1, background: t.surface1, border: `1px solid ${t.border}`,
                        borderRadius: t.r.sm, padding: '4px 8px',
                        fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
                      }}
                      placeholder="Назва поля"
                    />

                    {/* fill_mode */}
                    <select
                      value={field.fill_mode || 'both'}
                      onChange={e => updateField(idx, { fill_mode: e.target.value })}
                      style={{
                        background: t.surface1, border: `1px solid ${t.border}`,
                        borderRadius: t.r.sm, padding: '4px 8px',
                        fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none',
                      }}
                    >
                      {FILL_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>

                    {/* Lock toggle */}
                    <button
                      onClick={() => toggleLock(field.key)}
                      title={isLocked ? 'Заблоковано — натисни щоб розблокувати' : 'Вільне — натисни щоб заблокувати'}
                      style={{
                        width: 28, height: 28, borderRadius: t.r.sm,
                        background: isLocked ? t.accentDim : t.surface3,
                        border: `1px solid ${isLocked ? t.accent : t.border}`,
                        cursor: 'pointer', fontSize: 13, display: 'flex',
                        alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      {isLocked ? '🔒' : '🔓'}
                    </button>
                  </div>

                  {/* Hint */}
                  <input
                    value={field.hint || ''}
                    onChange={e => updateField(idx, { hint: e.target.value })}
                    placeholder="Підказка для менеджера (необов'язково)"
                    style={{
                      background: t.surface1, border: `1px solid ${t.border}`,
                      borderRadius: t.r.sm, padding: '4px 8px',
                      fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none', width: '100%',
                    }}
                  />

                  {/* AI prompt — only for text fields with fill_mode source|both */}
                  {field.type === 'text' && (field.fill_mode === 'source' || field.fill_mode === 'both') && (
                    <textarea
                      value={field.ai_prompt || ''}
                      onChange={e => updateField(idx, { ai_prompt: e.target.value })}
                      placeholder="AI-промпт: що витягнути з Confluence для цього поля"
                      rows={2}
                      style={{
                        background: t.surface1, border: `1px solid ${t.border}`,
                        borderRadius: t.r.sm, padding: '6px 8px',
                        fontSize: 11, color: t.textSub, fontFamily: t.font,
                        outline: 'none', width: '100%', resize: 'vertical',
                      }}
                    />
                  )}
                </div>
              );
            })
          )}

          {fieldsDef.length > 0 && (
            <button onClick={saveInterface} style={{
              padding: '9px 0', background: t.accent, color: t.btnPrimaryText,
              border: 'none', borderRadius: t.r.lg,
              fontSize: 13, fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
            }}>
              Зберегти fill-інтерфейс
            </button>
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify no import errors**

In browser, navigate to a TemplateBuilder page (before wiring it in). Open DevTools → Console. No import errors should appear for `injectFills`.

- [ ] **Step 3: Commit**

```bash
git add src/components/SectionEditor.jsx
git commit -m "feat: add SectionEditor component with AI chat and fill interface tabs"
```

---

### Task 6: TemplateBuilder — Wire SectionEditor + Publish

**Files:**
- Modify: `src/pages/TemplateBuilder.jsx`

Two changes:
1. Replace the inline section editor inside `SortableSection` with `<SectionEditor>`
2. Add publish button + status badge near the template name

- [ ] **Step 1: Add import**

At the top of `src/pages/TemplateBuilder.jsx`, add:
```js
import SectionEditor from '../components/SectionEditor';
```

- [ ] **Step 2: Replace inline section editor with SectionEditor**

Inside `SortableSection`, find the block that renders the expanded editor (the `if (isExpanded)` or similar block that shows `ai_prompt`, `fields_definition` fields). Replace the entire inner editor JSX with:

```jsx
<SectionEditor
  section={sec}
  accentColor={template?.accent || '#7c3aed'}
  onSaved={() => {
    // Refresh the section from DB to reflect saved changes
    supabase
      .from('template_sections')
      .select('*')
      .eq('id', sec.id)
      .single()
      .then(({ data }) => {
        if (data) setSections(prev => prev.map(s => s.id === data.id ? data : s));
      });
  }}
/>
```

Note: `sec` is the section object passed to `SortableSection`, `setSections` is the state setter from the parent.

- [ ] **Step 3: Add publish button to template header**

In the template name header area (near line 132–170 in TemplateBuilder.jsx), add a publish button and status badge. Find the JSX block that renders the template name editor and add after it:

```jsx
{/* Publish status + button */}
<div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
  <span style={{
    fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
    letterSpacing: '0.08em',
    color: template?.status === 'published' ? '#4ade80' : t.textMuted,
    background: template?.status === 'published' ? '#1a2e1a' : t.surface2,
    border: `1px solid ${template?.status === 'published' ? '#2d5a2d' : t.border}`,
    padding: '3px 8px', borderRadius: 4,
  }}>
    {template?.status === 'published' ? `✓ Published v${template.version}` : 'Draft'}
  </span>
  {template?.status !== 'published' && (
    <button
      onClick={async () => {
        const hasSections = sections.some(s => s.slide_html);
        if (!hasSections) {
          alert('Додайте хоча б одну секцію зі слайдом перед публікацією.');
          return;
        }
        const { data } = await supabase
          .from('templates')
          .update({ status: 'published', version: (template.version || 1) + 1 })
          .eq('id', template.id)
          .select('status, version')
          .single();
        if (data) setTemplate(prev => ({ ...prev, ...data }));
      }}
      style={{
        padding: '5px 14px', background: t.accent,
        color: t.btnPrimaryText, border: 'none',
        borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
        fontFamily: t.font, cursor: 'pointer',
      }}
    >
      Опублікувати
    </button>
  )}
  {template?.status === 'published' && (
    <button
      onClick={async () => {
        const { data } = await supabase
          .from('templates')
          .update({ status: 'draft' })
          .eq('id', template.id)
          .select('status')
          .single();
        if (data) setTemplate(prev => ({ ...prev, ...data }));
      }}
      style={{
        padding: '5px 12px', background: 'none',
        color: t.textMuted, border: `1px solid ${t.border}`,
        borderRadius: t.r.md, fontSize: 11,
        fontFamily: t.font, cursor: 'pointer',
      }}
    >
      Повернути в draft
    </button>
  )}
</div>
```

Note: `template` and `setTemplate` are the existing state variables in TemplateBuilder. If the TemplateBuilder uses a different state variable name for the template object, use that name instead.

- [ ] **Step 4: Manual test**

1. Open a template in TemplateBuilder
2. Expand a section — should now show the SectionEditor with "Дизайн слайда" and "Fill-інтерфейс" tabs
3. Type "Слайд з заголовком і двома колонками" in the chat → click "→ Відправити"
4. Verify an iframe preview appears on the right
5. Switch to Fill-інтерфейс tab — verify fields appeared
6. Click "Опублікувати" — badge should change to "✓ Published v2"

- [ ] **Step 5: Commit**

```bash
git add src/pages/TemplateBuilder.jsx
git commit -m "feat: wire SectionEditor into TemplateBuilder, add publish/draft toggle"
```

---

### Task 7: Filter Published Templates in NewPresentationModal

**Files:**
- Modify: `src/components/ProjectContent.jsx`

The `NewPresentationModal` currently loads all templates for the project. After migration, managers should only see published templates.

- [ ] **Step 1: Find the templates query in NewPresentationModal**

In `src/components/ProjectContent.jsx`, search for the `NewPresentationModal` component. Find the `useEffect` or query that loads templates (likely a `supabase.from('templates').select(...).eq('project_id', ...)` call).

- [ ] **Step 2: Add status filter**

Add `.eq('status', 'published')` to the query:

```js
// Before:
supabase
  .from('templates')
  .select('id, name')
  .eq('project_id', projectId)

// After:
supabase
  .from('templates')
  .select('id, name, status')
  .eq('project_id', projectId)
  .eq('status', 'published')
```

- [ ] **Step 3: Handle empty state**

If `templates` is empty after the filter, show a message in the modal dropdown:

```jsx
{templates.length === 0 ? (
  <option disabled value="">Немає опублікованих шаблонів</option>
) : (
  templates.map(tpl => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)
)}
```

- [ ] **Step 4: Manual test**

1. Open a project where no templates are published
2. Click "New presentation" — dropdown should show "Немає опублікованих шаблонів"
3. Publish a template in TemplateBuilder
4. Click "New presentation" again — that template should appear in the dropdown

- [ ] **Step 5: Commit**

```bash
git add src/components/ProjectContent.jsx
git commit -m "feat: filter NewPresentationModal to show only published templates"
```

---

## Self-Review

**Spec coverage:**
- ✅ `slide_html`, `locked_elements` added to `template_sections` (Task 1)
- ✅ `status`, `version` added to `templates` (Task 1)
- ✅ `generate-slide-html` Edge Function with system prompt constraints (Task 2)
- ✅ `generate-fill-interface` Edge Function parsing `data-fill-key` (Task 3)
- ✅ `injectFills` utility with CSP meta injection (Task 4)
- ✅ SectionEditor: Design tab with AI chat + iframe preview (Task 5)
- ✅ SectionEditor: Fill Interface tab with fill_mode, lock, ai_prompt (Task 5)
- ✅ Publish button with version increment (Task 6)
- ✅ "Повернути в draft" button (Task 6)
- ✅ Filter published templates in NewPresentationModal (Task 7)
- ✅ Sandboxed iframe (`sandbox=""`) + CSP meta (Tasks 4, 5)
- ✅ `fields_definition` gains `fill_mode`, `hint`, `ai_prompt` per field (Task 5)

**Placeholder scan:** No TBDs or placeholder steps found.

**Type consistency:** `fieldsDef` state in SectionEditor matches the `fields_definition` JSONB shape used in `generate-fill-interface` output and saved to `template_sections`. `locked` array of strings matches `locked_elements` column.
