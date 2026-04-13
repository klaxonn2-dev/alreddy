# Unified Slide Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace TemplateBuilder and PresentationFillPage with a unified Keynote-style layout where designer authors slides via AI chat and manager fills slides via AI chat — both using a shared `SlideEditorShell`.

**Architecture:** `SlideEditorShell` (filmstrip + canvas + right-panel slot) is the shared layout. `DesignerPanel` (migrated from SectionEditor) and `ManagerPanel` (new, uses `fill-from-chat` Edge Function) plug into the slot. Both pages wire up the shell with role-specific topbars and panels.

**Tech Stack:** React, Supabase Edge Functions (Deno), Claude API (claude-sonnet-4-6), sandboxed `<iframe>`, `injectFills()`

---

## File Structure

| File | Action | Purpose |
|------|--------|---------|
| `supabase/functions/fill-from-chat/index.ts` | Create | Edge Function: maps manager chat message to fill keys |
| `src/components/SlideEditorShell.jsx` | Create | Layout: filmstrip + canvas + right-panel slot |
| `src/components/DesignerPanel.jsx` | Create | Designer right panel: AI chat tabs (migrated from SectionEditor) |
| `src/components/ManagerPanel.jsx` | Create | Manager right panel: fill chat, calls fill-from-chat |
| `src/pages/TemplateBuilder.jsx` | Rewrite | Use SlideEditorShell + DesignerPanel |
| `src/pages/PresentationFillPage.jsx` | Rewrite | Use SlideEditorShell + ManagerPanel |

---

## Task 1: `fill-from-chat` Edge Function

**Files:**
- Create: `supabase/functions/fill-from-chat/index.ts`

- [ ] **Step 1: Create the Edge Function file**

```typescript
// supabase/functions/fill-from-chat/index.ts

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

  let body: {
    message?: string;
    fields_definition?: Array<{ key: string; label?: string; type?: string; hint?: string }>;
    current_inputs?: Record<string, string>;
    section_title?: string;
  };
  try { body = await req.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { message, fields_definition = [], current_inputs = {}, section_title = '' } = body;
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

  const fieldDescriptions = fields_definition
    .map(f => `- key: "${f.key}", label: "${f.label || f.key}", type: "${f.type || 'text'}"${f.hint ? `, hint: "${f.hint}"` : ''}`)
    .join('\n');

  const systemPrompt = `You are a presentation fill assistant. Extract field values from the user's message and map them to the correct field keys.

Section: "${section_title}"
Fields to fill:
${fieldDescriptions || '(no fields defined)'}

RULES:
1. Return ONLY valid JSON — no markdown fences, no explanation
2. Output format: {"inputs": {"key": "value", ...}, "clarification": null}
3. If you cannot confidently map the message to any field, set inputs to {} and set clarification to a specific question asking what you need
4. Only include fields you can confidently extract — omit fields not mentioned in the message
5. For text fields, preserve the user's exact wording
6. Never invent or fabricate content — only use what the user provided
7. If message has content for multiple fields, extract all of them`;

  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': anthropicKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: message }],
    }),
  });

  if (!anthropicRes.ok) {
    return new Response(JSON.stringify({ error: 'AI request failed' }), {
      status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const anthropicData = await anthropicRes.json();
  const rawText = anthropicData.content?.[0]?.text?.trim() || '';

  let parsed: { inputs?: Record<string, string>; clarification?: string | null };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return new Response(JSON.stringify({ error: 'Failed to parse AI response', raw: rawText }), {
      status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Only allow keys that exist in fields_definition
  const allowedKeys = new Set(fields_definition.map(f => f.key));
  const safeInputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.inputs || {})) {
    if (allowedKeys.has(key) && typeof value === 'string') {
      safeInputs[key] = value;
    }
  }

  return new Response(
    JSON.stringify({ inputs: safeInputs, clarification: parsed.clarification || null }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
```

- [ ] **Step 2: Deploy the Edge Function**

```bash
npx supabase functions deploy fill-from-chat
```

Expected: `Deployed fill-from-chat`

- [ ] **Step 3: Smoke test — missing message returns 400**

```bash
curl -s -X POST \
  "$(npx supabase functions url fill-from-chat)" \
  -H "Authorization: Bearer test" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```

Expected: `{"error":"message is required"}`

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/fill-from-chat/index.ts
git commit -m "feat: add fill-from-chat edge function"
```

---

## Task 2: `SlideEditorShell` component

**Files:**
- Create: `src/components/SlideEditorShell.jsx`

- [ ] **Step 1: Create the component**

```jsx
// src/components/SlideEditorShell.jsx
import { injectFills } from '../lib/injectFills';
import { t } from '../tokens';

/**
 * Shared layout for template authoring and presentation filling.
 * Has no knowledge of roles — only layout.
 *
 * Props:
 *   sections        — array of template_sections rows (may have _filled: bool)
 *   activeSectionId — id of the currently selected section
 *   onSectionChange — (id: string) => void
 *   rightPanel      — JSX rendered in the right panel slot
 *   topbar          — JSX rendered in the topbar
 *   onAddSection    — () => void | undefined; if undefined, "+" button is hidden
 *   currentInputs   — { [key]: value } for the active section's canvas; defaults to {}
 */
export default function SlideEditorShell({
  sections,
  activeSectionId,
  onSectionChange,
  rightPanel,
  topbar,
  onAddSection,
  currentInputs = {},
}) {
  const activeSection = sections.find(s => s.id === activeSectionId) || sections[0] || null;
  const renderedHtml = activeSection?.slide_html
    ? injectFills(activeSection.slide_html, currentInputs)
    : '';

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100vh',
      background: t.bg, fontFamily: t.font, color: t.text, overflow: 'hidden',
    }}>
      {/* Topbar */}
      <div style={{
        height: 48, flexShrink: 0,
        background: t.surface1, borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', padding: '0 16px', gap: 10,
      }}>
        {topbar}
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* Filmstrip */}
        <div style={{
          width: 72, flexShrink: 0,
          background: t.surface1, borderRight: `1px solid ${t.border}`,
          display: 'flex', flexDirection: 'column',
          padding: '10px 6px', gap: 6, overflowY: 'auto',
        }}>
          {sections.map((sec, idx) => {
            const isActive = sec.id === activeSectionId;
            const isEmpty = !sec.slide_html;
            return (
              <button
                key={sec.id}
                onClick={() => onSectionChange(sec.id)}
                title={sec.name}
                style={{
                  width: 60, height: 38, flexShrink: 0,
                  background: isActive ? t.accentDim : isEmpty ? 'transparent' : t.surface2,
                  border: isActive
                    ? `1.5px solid ${t.accent}`
                    : isEmpty
                    ? `1px dashed ${t.border}`
                    : `1px solid ${t.border}`,
                  borderRadius: t.r.md, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  position: 'relative', padding: 0,
                  boxShadow: isActive ? `0 0 0 1px ${t.accent}40` : 'none',
                  transition: t.trans,
                }}
              >
                <span style={{ fontSize: 10, fontWeight: 600, color: isActive ? t.accent : t.textMuted }}>
                  {sec._filled ? '✓' : idx + 1}
                </span>
                {sec._filled && (
                  <span style={{
                    position: 'absolute', inset: 0, borderRadius: t.r.md,
                    border: '1.5px solid #2d5a2d', pointerEvents: 'none',
                  }} />
                )}
              </button>
            );
          })}

          {onAddSection && (
            <button
              onClick={onAddSection}
              title="Додати секцію"
              style={{
                width: 60, height: 28, flexShrink: 0,
                background: 'transparent', border: `1px dashed ${t.border}`,
                borderRadius: t.r.md, cursor: 'pointer',
                color: t.textMuted, fontSize: 18,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: t.trans,
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = t.accent; e.currentTarget.style.color = t.accent; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = t.border; e.currentTarget.style.color = t.textMuted; }}
            >
              +
            </button>
          )}
        </div>

        {/* Canvas */}
        <div style={{
          flex: 1, background: t.bg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 32, overflow: 'hidden',
        }}>
          <div style={{
            width: '100%', maxWidth: 960,
            aspectRatio: '16 / 9',
            background: '#090910', borderRadius: t.r.xl,
            border: `1px solid ${t.border}`,
            overflow: 'hidden',
            boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {renderedHtml ? (
              <iframe
                sandbox=""
                srcDoc={renderedHtml}
                style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
                title="Slide preview"
              />
            ) : (
              <p style={{ fontSize: 13, color: t.textMuted }}>Опиши слайд у чаті →</p>
            )}
          </div>
        </div>

        {/* Right panel slot */}
        <div style={{
          width: 280, flexShrink: 0,
          background: t.surface1, borderLeft: `1px solid ${t.border}`,
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          {rightPanel}
        </div>

      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify it renders without errors**

Open `http://localhost:5173` (run `npm run dev` if not running), navigate to any template in TemplateBuilder. The page should still show the old UI (SlideEditorShell is not wired up yet). No console errors from the new file.

Actually just check that the file imports cleanly — no syntax errors. You can temporarily import it in App.jsx and remove the import.

- [ ] **Step 3: Commit**

```bash
git add src/components/SlideEditorShell.jsx
git commit -m "feat: add SlideEditorShell layout component"
```

---

## Task 3: `DesignerPanel` component

**Files:**
- Create: `src/components/DesignerPanel.jsx`

This is a refactored version of `SectionEditor.jsx`. Key changes:
- No inline iframe preview (canvas lives in SlideEditorShell)
- Adds `onSlideHtmlChange` callback to push new HTML to parent
- Auto-switches to "Поля" tab after first successful generation
- Fits in a flex column container (height: 100%)

- [ ] **Step 1: Create the component**

```jsx
// src/components/DesignerPanel.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

const FILL_MODES = ['direct', 'source', 'both'];

/**
 * Right panel for TemplateBuilder.
 * Props:
 *   section           — template_sections row
 *   accentColor       — string hex color
 *   onSlideHtmlChange — (html: string) => void — called when AI generates new HTML
 *   onSaved           — () => void — called after successful DB save
 *
 * Key this component on section.id so state resets when section changes.
 */
export default function DesignerPanel({ section, accentColor, onSlideHtmlChange, onSaved }) {
  const [tab, setTab]               = useState('design');
  const [chatInput, setChatInput]   = useState('');
  const [messages, setMessages]     = useState([]);
  const [slideHtml, setSlideHtml]   = useState(section.slide_html || '');
  const [fieldsDef, setFieldsDef]   = useState(section.fields_definition || []);
  const [locked, setLocked]         = useState(section.locked_elements || []);
  const [busy, setBusy]             = useState(false);
  const [saveStatus, setSaveStatus] = useState(''); // '' | 'saving' | 'saved'
  const chatEndRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Push slide HTML up to parent whenever it changes
  useEffect(() => { onSlideHtmlChange?.(slideHtml); }, [slideHtml]);

  const handleSend = async () => {
    const msg = chatInput.trim();
    if (!msg || busy) return;
    setBusy(true);
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', content: msg }]);

    try {
      const { data, error } = await supabase.functions.invoke('generate-slide-html', {
        body: { message: msg, existing_html: slideHtml || null, accent_color: accentColor || '#7c3aed' },
      });

      if (error || !data?.html) {
        setMessages(prev => [...prev, { role: 'assistant', content: 'Не вдалося згенерувати слайд. Спробуй ще раз.' }]);
        return;
      }

      setSlideHtml(data.html);
      setMessages(prev => [...prev, { role: 'assistant', content: '✓ Слайд оновлено' }]);

      // Auto-generate fill interface
      const { data: ifData } = await supabase.functions.invoke('generate-fill-interface', {
        body: { html: data.html },
      });

      if (ifData?.fields_definition) {
        setFieldsDef(prev => {
          const prevMap = Object.fromEntries(prev.map(f => [f.key, f]));
          return ifData.fields_definition.map(nf =>
            prevMap[nf.key] ? { ...nf, ...prevMap[nf.key] } : nf
          );
        });
        setLocked(prev => {
          const newKeys = new Set(ifData.fields_definition.map(f => f.key));
          return prev.filter(k => newKeys.has(k));
        });
        // Auto-switch to fields tab after first generation
        setTab('interface');
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Помилка мережі. Спробуй ще раз.' }]);
    } finally {
      setBusy(false);
    }
  };

  const saveSlide = async () => {
    setSaveStatus('saving');
    const { error } = await supabase.from('template_sections')
      .update({ slide_html: slideHtml })
      .eq('id', section.id);
    if (error) { setSaveStatus(''); return; }
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus(''), 2000);
    onSaved?.();
  };

  const saveInterface = async () => {
    setSaveStatus('saving');
    const { error } = await supabase.from('template_sections')
      .update({ fields_definition: fieldsDef, locked_elements: locked })
      .eq('id', section.id);
    if (error) { setSaveStatus(''); return; }
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus(''), 2000);
    onSaved?.();
  };

  const updateField = (idx, patch) =>
    setFieldsDef(prev => prev.map((f, i) => i === idx ? { ...f, ...patch } : f));

  const toggleLock = (key) =>
    setLocked(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${t.border}`, flexShrink: 0 }}>
        {[['design', '✦ Дизайн'], ['interface', '⊞ Поля']].map(([tabId, label]) => (
          <button key={tabId} onClick={() => setTab(tabId)} style={{
            padding: '10px 14px', background: 'none', border: 'none',
            borderBottom: tab === tabId ? `2px solid ${t.accent}` : '2px solid transparent',
            color: tab === tabId ? t.text : t.textMuted,
            fontSize: 12, fontWeight: 600, fontFamily: t.font,
            cursor: 'pointer', marginBottom: -1, whiteSpace: 'nowrap',
          }}>
            {label}
          </button>
        ))}
        {saveStatus && (
          <span style={{
            marginLeft: 'auto', fontSize: 11, alignSelf: 'center', paddingRight: 12,
            color: saveStatus === 'saved' ? '#4ade80' : t.textMuted,
          }}>
            {saveStatus === 'saving' ? 'Збереження…' : '✓ Збережено'}
          </span>
        )}
      </div>

      {/* Design tab */}
      {tab === 'design' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 12, gap: 8, overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {messages.length === 0 && (
              <p style={{ fontSize: 11, color: t.textMuted, margin: 0, lineHeight: 1.6 }}>
                Опишіть слайд — AI згенерує HTML/CSS.<br />
                Наприклад: "Слайд з 4 мокапами, темний фон, заголовок зверху"
              </p>
            )}
            {messages.map((m, i) => (
              <div key={i} style={{
                padding: '6px 10px', borderRadius: t.r.lg,
                background: m.role === 'user' ? t.accentDim : t.surface2,
                fontSize: 12, color: m.role === 'user' ? t.accent : t.textSub,
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '90%', lineHeight: 1.5,
              }}>
                {m.content}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <textarea
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="Опишіть слайд…"
            rows={3}
            style={{
              resize: 'none', background: t.surface2, border: `1px solid ${t.border}`,
              borderRadius: t.r.md, padding: '8px 10px',
              fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none', flexShrink: 0,
            }}
          />
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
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
                padding: '8px 12px', background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, fontSize: 12, color: t.textSub,
                fontFamily: t.font, cursor: 'pointer',
              }}>
                Зберегти
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fields tab */}
      {tab === 'interface' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {fieldsDef.length === 0 ? (
            <p style={{ fontSize: 12, color: t.textMuted }}>
              Спочатку згенеруйте слайд — поля з'являться автоматично.
            </p>
          ) : (
            fieldsDef.map((field, idx) => {
              const isLocked = locked.includes(field.key);
              return (
                <div key={field.key} style={{
                  background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.lg, padding: '10px 12px',
                  display: 'flex', flexDirection: 'column', gap: 8,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 10, fontFamily: 'monospace', color: t.accent, minWidth: 60 }}>
                      {field.key}
                    </span>
                    <span style={{ fontSize: 9, color: t.textMuted, background: t.surface3, padding: '2px 5px', borderRadius: 3 }}>
                      {field.type}
                    </span>
                    <input
                      value={field.label}
                      onChange={e => updateField(idx, { label: e.target.value })}
                      style={{
                        flex: 1, minWidth: 60, background: t.surface1, border: `1px solid ${t.border}`,
                        borderRadius: t.r.sm, padding: '4px 8px',
                        fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
                      }}
                      placeholder="Назва поля"
                    />
                    <select
                      value={field.fill_mode || 'both'}
                      onChange={e => updateField(idx, { fill_mode: e.target.value })}
                      style={{
                        background: t.surface1, border: `1px solid ${t.border}`,
                        borderRadius: t.r.sm, padding: '4px 6px',
                        fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none',
                      }}
                    >
                      {FILL_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <button
                      onClick={() => toggleLock(field.key)}
                      title={isLocked ? 'Розблокувати' : 'Заблокувати'}
                      style={{
                        width: 26, height: 26, borderRadius: t.r.sm,
                        background: isLocked ? t.accentDim : t.surface3,
                        border: `1px solid ${isLocked ? t.accent : t.border}`,
                        cursor: 'pointer', fontSize: 12, display: 'flex',
                        alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      {isLocked ? '🔒' : '🔓'}
                    </button>
                  </div>
                  <input
                    value={field.hint || ''}
                    onChange={e => updateField(idx, { hint: e.target.value })}
                    placeholder="Підказка для менеджера (необов'язково)"
                    style={{
                      background: t.surface1, border: `1px solid ${t.border}`,
                      borderRadius: t.r.sm, padding: '4px 8px',
                      fontSize: 11, color: t.textSub, fontFamily: t.font,
                      outline: 'none', width: '100%', boxSizing: 'border-box',
                    }}
                  />
                  {field.type === 'text' && (field.fill_mode === 'source' || field.fill_mode === 'both') && (
                    <textarea
                      value={field.ai_prompt || ''}
                      onChange={e => updateField(idx, { ai_prompt: e.target.value })}
                      placeholder="AI-промпт для Confluence-екстракції"
                      rows={2}
                      style={{
                        background: t.surface1, border: `1px solid ${t.border}`,
                        borderRadius: t.r.sm, padding: '6px 8px',
                        fontSize: 11, color: t.textSub, fontFamily: t.font,
                        outline: 'none', width: '100%', resize: 'vertical', boxSizing: 'border-box',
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
              Зберегти поля
            </button>
          )}
        </div>
      )}

    </div>
  );
}
```

- [ ] **Step 2: Verify no syntax errors**

```bash
npm run build 2>&1 | grep -E "error|Error" | head -20
```

Expected: no errors referencing `DesignerPanel.jsx`

- [ ] **Step 3: Commit**

```bash
git add src/components/DesignerPanel.jsx
git commit -m "feat: add DesignerPanel component (migrated from SectionEditor)"
```

---

## Task 4: `ManagerPanel` component

**Files:**
- Create: `src/components/ManagerPanel.jsx`

- [ ] **Step 1: Create the component**

```jsx
// src/components/ManagerPanel.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

/**
 * Right panel for PresentationFillPage.
 * Props:
 *   section        — template_sections row (with fields_definition, name)
 *   currentInputs  — { [key]: value } — current fill values for this section
 *   onInputsChange — (inputs: object) => void — called when AI returns new fill values
 *
 * Key this component on section.id so messages reset when section changes.
 */
export default function ManagerPanel({ section, currentInputs, onInputsChange }) {
  const [messages, setMessages]   = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [busy, setBusy]           = useState(false);
  const chatEndRef = useRef(null);

  // Greeting on mount (component is keyed by section.id, so this runs each time section changes)
  useEffect(() => {
    const fields = section.fields_definition || [];
    if (fields.length === 0) {
      setMessages([{ role: 'assistant', content: 'Ця секція ще не має полів для заповнення.' }]);
      return;
    }
    const fieldNames = fields.map(f => f.label || f.key).join(', ');
    setMessages([{
      role: 'assistant',
      content: `${section.name}: потрібно заповнити — ${fieldNames}. Напиши або встав текст, я розкладу по полях.`,
    }]);
  }, []);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const handleSend = async () => {
    const msg = chatInput.trim();
    if (!msg || busy) return;
    setBusy(true);
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', content: msg }]);

    try {
      const { data, error } = await supabase.functions.invoke('fill-from-chat', {
        body: {
          message: msg,
          fields_definition: section.fields_definition || [],
          current_inputs: currentInputs,
          section_title: section.name,
        },
      });

      if (error || !data) {
        setMessages(prev => [...prev, { role: 'assistant', content: 'Не вдалося заповнити. Спробуй ще раз.' }]);
        return;
      }

      if (data.clarification) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.clarification }]);
        return;
      }

      const filledCount = Object.keys(data.inputs || {}).length;
      if (filledCount > 0) {
        onInputsChange({ ...currentInputs, ...data.inputs });
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: `✓ Заповнено ${filledCount} ${filledCount === 1 ? 'поле' : 'поля'}. Слайд оновлено.`,
        }]);
      } else {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: 'Не вдалося розпізнати поля. Спробуй описати детальніше.',
        }]);
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Помилка мережі. Спробуй ще раз.' }]);
    } finally {
      setBusy(false);
    }
  };

  const fieldsCount = (section.fields_definition || []).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Section header */}
      <div style={{ padding: '10px 14px 9px', borderBottom: `1px solid ${t.border}`, flexShrink: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: t.text }}>{section.name}</div>
        <div style={{ fontSize: 10, color: t.textMuted, marginTop: 2 }}>
          {fieldsCount} {fieldsCount === 1 ? 'поле' : 'поля'}
        </div>
      </div>

      {/* Chat messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.map((m, i) => (
          <div key={i} style={{
            padding: '7px 10px', borderRadius: t.r.lg,
            background: m.role === 'user' ? t.accentDim : t.surface2,
            fontSize: 12, color: m.role === 'user' ? t.accent : t.textSub,
            alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
            maxWidth: '92%', lineHeight: 1.5,
          }}>
            {m.content}
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Input */}
      <div style={{ padding: '8px 12px 12px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <textarea
          value={chatInput}
          onChange={e => setChatInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="Напиши або встав текст…"
          rows={3}
          style={{
            resize: 'none', background: t.surface2, border: `1px solid ${t.border}`,
            borderRadius: t.r.md, padding: '8px 10px',
            fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
          }}
        />
        <button onClick={handleSend} disabled={!chatInput.trim() || busy} style={{
          padding: '8px',
          background: busy || !chatInput.trim() ? t.surface3 : t.accent,
          color: busy || !chatInput.trim() ? t.textMuted : t.btnPrimaryText,
          border: 'none', borderRadius: t.r.md,
          fontSize: 12, fontWeight: 600, fontFamily: t.font,
          cursor: busy || !chatInput.trim() ? 'default' : 'pointer',
        }}>
          {busy ? 'Заповнення…' : '→ Заповнити'}
        </button>
      </div>

    </div>
  );
}
```

- [ ] **Step 2: Verify no syntax errors**

```bash
npm run build 2>&1 | grep -E "error|Error" | head -20
```

Expected: no errors referencing `ManagerPanel.jsx`

- [ ] **Step 3: Commit**

```bash
git add src/components/ManagerPanel.jsx
git commit -m "feat: add ManagerPanel component with fill-from-chat integration"
```

---

## Task 5: Rewrite `TemplateBuilder`

**Files:**
- Modify: `src/pages/TemplateBuilder.jsx`

Replaces the current list-based layout with `SlideEditorShell + DesignerPanel`. Removes: DnD, SortableSection, TeamsPanel (out of scope for this redesign). Keeps: fetch logic, publish/unpublish logic, inline name editing.

- [ ] **Step 1: Replace the file contents**

```jsx
// src/pages/TemplateBuilder.jsx
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors } from '../tokens';
import SlideEditorShell from '../components/SlideEditorShell';
import DesignerPanel from '../components/DesignerPanel';

export default function TemplateBuilder() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const navigate = useNavigate();

  const [template, setTemplate]               = useState(null);
  const [sections, setSections]               = useState([]);
  const [activeSectionId, setActiveSectionId] = useState(null);
  const [editingName, setEditingName]         = useState(false);
  const [nameVal, setNameVal]                 = useState('');
  const [loading, setLoading]                 = useState(true);

  useEffect(() => {
    if (!orgSlug || !projectSlug || !templateSlug) return;
    supabase
      .from('templates')
      .select('id, name, slug, accent, status, version, project_id, projects!inner(slug, organizations!inner(slug))')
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
          .select('id, order_index, name, type, fields_definition, ai_prompt, slide_html, locked_elements')
          .eq('template_id', data.id)
          .order('order_index');
      })
      .then(res => {
        if (res?.data) {
          setSections(res.data);
          if (res.data.length > 0) setActiveSectionId(res.data[0].id);
        }
        setLoading(false);
      });
  }, [orgSlug, projectSlug, templateSlug]);

  const addSection = async () => {
    const { data } = await supabase
      .from('template_sections')
      .insert({
        template_id: template.id,
        order_index: sections.length,
        name: `Секція ${sections.length + 1}`,
        type: 'dynamic',
        fields_definition: [],
        ai_prompt: '',
      })
      .select()
      .single();
    if (data) {
      setSections(prev => [...prev, data]);
      setActiveSectionId(data.id);
    }
  };

  const saveName = async () => {
    const trimmed = nameVal.trim();
    if (!trimmed || trimmed === template.name) { setEditingName(false); return; }
    await supabase.from('templates').update({ name: trimmed }).eq('id', template.id);
    setTemplate(prev => ({ ...prev, name: trimmed }));
    setEditingName(false);
  };

  const publish = async () => {
    const hasSections = sections.some(s => s.slide_html);
    if (!hasSections) { alert('Додайте хоча б одну секцію зі слайдом.'); return; }
    const { data } = await supabase
      .from('templates')
      .update({ status: 'published', version: (template.version || 1) + 1 })
      .eq('id', template.id)
      .select('status, version')
      .single();
    if (data) setTemplate(prev => ({ ...prev, ...data }));
  };

  const unpublish = async () => {
    const { data } = await supabase
      .from('templates')
      .update({ status: 'draft' })
      .eq('id', template.id)
      .select('status')
      .single();
    if (data) setTemplate(prev => ({ ...prev, ...data }));
  };

  if (loading) return <Spinner />;
  if (!template) return <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Template not found.</div>;

  const activeSection = sections.find(s => s.id === activeSectionId) || null;
  const isPublished   = template.status === 'published';

  const topbar = (
    <>
      <button
        onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: t.textMuted, fontSize: 12, fontFamily: t.font,
          padding: 0, whiteSpace: 'nowrap',
        }}
      >
        ← Шаблони
      </button>

      {editingName ? (
        <input
          autoFocus
          value={nameVal}
          onChange={e => setNameVal(e.target.value)}
          onBlur={saveName}
          onKeyDown={e => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }}
          style={{
            background: 'transparent', border: 'none',
            borderBottom: `1px solid ${t.accent}`,
            fontSize: 14, fontWeight: 700, color: t.text,
            fontFamily: t.font, outline: 'none',
          }}
        />
      ) : (
        <span
          onClick={() => setEditingName(true)}
          style={{ fontSize: 14, fontWeight: 700, color: t.text, cursor: 'text' }}
        >
          {template.name}
        </span>
      )}

      <span style={{
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
        padding: '3px 8px', borderRadius: t.r.sm,
        background: isPublished ? '#1a2e1a' : t.surface2,
        border: `1px solid ${isPublished ? '#2d5a2d' : t.border}`,
        color: isPublished ? '#4ade80' : t.textMuted,
      }}>
        {isPublished ? `✓ Published v${template.version}` : 'Draft'}
      </span>

      <div style={{ flex: 1 }} />

      {!isPublished && (
        <button onClick={publish} style={{
          padding: '6px 14px', background: t.accent, color: t.btnPrimaryText,
          border: 'none', borderRadius: t.r.md,
          fontSize: 12, fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
        }}>
          Опублікувати
        </button>
      )}
      {isPublished && (
        <button onClick={unpublish} style={{
          padding: '6px 12px', background: 'none', color: t.textMuted,
          border: `1px solid ${t.border}`, borderRadius: t.r.md,
          fontSize: 11, fontFamily: t.font, cursor: 'pointer',
        }}>
          Повернути в draft
        </button>
      )}
    </>
  );

  return (
    <SlideEditorShell
      sections={sections}
      activeSectionId={activeSectionId}
      onSectionChange={setActiveSectionId}
      onAddSection={addSection}
      currentInputs={{}}
      topbar={topbar}
      rightPanel={
        activeSection ? (
          <DesignerPanel
            key={activeSection.id}
            section={activeSection}
            accentColor={accentColors[template.accent] || '#7c3aed'}
            onSlideHtmlChange={(html) => {
              setSections(prev =>
                prev.map(s => s.id === activeSection.id ? { ...s, slide_html: html } : s)
              );
            }}
            onSaved={() => {
              supabase
                .from('template_sections')
                .select('id, order_index, name, type, fields_definition, ai_prompt, slide_html, locked_elements')
                .eq('id', activeSection.id)
                .single()
                .then(({ data }) => {
                  if (data) setSections(prev => prev.map(s => s.id === data.id ? data : s));
                });
            }}
          />
        ) : (
          <div style={{ padding: 20, color: t.textMuted, fontSize: 12, lineHeight: 1.6 }}>
            Натисни "+" зліва щоб додати першу секцію.
          </div>
        )
      }
    />
  );
}

function Spinner() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: t.bg }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}
```

- [ ] **Step 2: Start dev server and open a template**

```bash
npm run dev
```

Navigate to `/app/<orgSlug>/<projectSlug>/templates/<templateSlug>/edit`.

Verify:
- Page shows the new three-column layout (filmstrip + canvas + right panel)
- Existing sections appear as numbered thumbs in the filmstrip
- Clicking a thumb activates it (purple border)
- "+" button at the bottom of filmstrip adds a new section
- Right panel shows DesignerPanel with "✦ Дизайн" and "⊞ Поля" tabs
- Canvas shows the slide HTML if the section has one, or the empty state message
- Template name is editable (click to edit)
- Publish/draft badge and button work

- [ ] **Step 3: Verify slide generation still works**

In the "✦ Дизайн" tab, type a slide description and click "→ Відправити".
Verify:
- AI generates HTML
- Canvas updates with the new slide
- After generation, panel auto-switches to "⊞ Поля" tab
- Fields appear in the "⊞ Поля" tab

- [ ] **Step 4: Add tab state persistence per section**

DesignerPanel currently resets to `'design'` whenever the section changes (because of `key={section.id}`). Per spec, switching back to a section should restore the last active tab.

In `TemplateBuilder.jsx`, add `sectionTabs` state and pass `defaultTab` + `onTabChange` to DesignerPanel:

```jsx
// Add to TemplateBuilder state:
const [sectionTabs, setSectionTabs] = useState({}); // { [sectionId]: 'design' | 'interface' }

// In rightPanel prop — update DesignerPanel:
<DesignerPanel
  key={activeSection.id}
  section={activeSection}
  accentColor={accentColors[template.accent] || '#7c3aed'}
  defaultTab={sectionTabs[activeSection.id] || 'design'}
  onTabChange={(tab) => setSectionTabs(prev => ({ ...prev, [activeSection.id]: tab }))}
  onSlideHtmlChange={(html) => {
    setSections(prev =>
      prev.map(s => s.id === activeSection.id ? { ...s, slide_html: html } : s)
    );
  }}
  onSaved={() => {
    supabase
      .from('template_sections')
      .select('id, order_index, name, type, fields_definition, ai_prompt, slide_html, locked_elements')
      .eq('id', activeSection.id)
      .single()
      .then(({ data }) => {
        if (data) setSections(prev => prev.map(s => s.id === data.id ? data : s));
      });
  }}
/>
```

In `DesignerPanel.jsx`, accept and use the new props:

```jsx
// Change signature:
export default function DesignerPanel({ section, accentColor, onSlideHtmlChange, onSaved, defaultTab = 'design', onTabChange }) {
  const [tab, setTab] = useState(defaultTab);

// Wrap setTab to notify parent:
const handleTabChange = (newTab) => {
  setTab(newTab);
  onTabChange?.(newTab);
};

// Replace all setTab(...) calls with handleTabChange(...)
// And the auto-switch after generation:
handleTabChange('interface');
```

- [ ] **Step 5: Verify tab persistence**

In the browser:
1. Switch to section 1 → go to "⊞ Поля" tab
2. Click section 2 in filmstrip
3. Click section 1 again
4. Verify "⊞ Поля" tab is still active for section 1

- [ ] **Step 6: Commit**

```bash
git add src/pages/TemplateBuilder.jsx src/components/DesignerPanel.jsx
git commit -m "feat: rewrite TemplateBuilder with SlideEditorShell + DesignerPanel"
```

---

## Task 6: Rewrite `PresentationFillPage`

**Files:**
- Modify: `src/pages/PresentationFillPage.jsx`

Replaces the current fill UI with `SlideEditorShell + ManagerPanel`. Adds `slide_html` and `locked_elements` to the template_sections query (was missing). Keeps: save logic with debounce, fill state management.

- [ ] **Step 1: Replace the file contents**

```jsx
// src/pages/PresentationFillPage.jsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import SlideEditorShell from '../components/SlideEditorShell';
import ManagerPanel from '../components/ManagerPanel';

export default function PresentationFillPage() {
  const { orgSlug, projectSlug, presentationId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [presentation, setPresentation]       = useState(null);
  const [sections, setSections]               = useState([]);
  const [fills, setFills]                     = useState({}); // sectionId → fill record
  const [activeSectionId, setActiveSectionId] = useState(null);
  const [loading, setLoading]                 = useState(true);

  useEffect(() => {
    if (!presentationId) return;
    (async () => {
      const { data: pres } = await supabase
        .from('presentations')
        .select('id, name, template_id, templates(id, name, accent)')
        .eq('id', presentationId)
        .single();
      if (!pres) { setLoading(false); return; }
      setPresentation(pres);

      const { data: secs } = await supabase
        .from('template_sections')
        .select('id, order_index, name, type, fields_definition, ai_prompt, slide_html, locked_elements')
        .eq('template_id', pres.template_id)
        .order('order_index');
      const secList = secs || [];
      setSections(secList);
      if (secList.length) setActiveSectionId(secList[0].id);

      if (secList.length) {
        const { data: fillRows } = await supabase
          .from('section_fills')
          .select('id, template_section_id, team_name, status, inputs, order_index')
          .eq('presentation_id', presentationId);
        if (fillRows) {
          const map = {};
          fillRows.forEach(f => { map[f.template_section_id] = f; });
          setFills(map);
        }
      }
      setLoading(false);
    })();
  }, [presentationId]);

  const saveTimer = useRef(null);
  const fillsRef  = useRef(fills);
  useEffect(() => { fillsRef.current = fills; }, [fills]);
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const saveInputs = useCallback(async (sectionId, inputs) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const fill = fillsRef.current[sectionId];
      if (fill?.id) {
        await supabase
          .from('section_fills')
          .update({ inputs, status: 'draft' })
          .eq('id', fill.id);
      } else {
        const { data } = await supabase
          .from('section_fills')
          .insert({
            template_section_id: sectionId,
            presentation_id: presentationId,
            team_name: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Team',
            created_by: user?.id ?? null,
            inputs,
            status: 'draft',
            order_index: 0,
          })
          .select()
          .single();
        if (data) setFills(prev => ({ ...prev, [sectionId]: data }));
      }
    }, 800);
  }, [presentationId, user]);

  const handleInputsChange = useCallback((sectionId, inputs) => {
    setFills(prev => {
      const fill = prev[sectionId];
      return {
        ...prev,
        [sectionId]: fill
          ? { ...fill, inputs }
          : { template_section_id: sectionId, inputs, status: 'draft' },
      };
    });
    saveInputs(sectionId, inputs);
  }, [saveInputs]);

  if (loading) return <Spinner />;
  if (!presentation) return (
    <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Presentation not found.</div>
  );

  const activeSection  = sections.find(s => s.id === activeSectionId) || null;
  const currentInputs  = fills[activeSectionId]?.inputs || {};
  const filledCount    = sections.filter(s => Object.values(fills[s.id]?.inputs || {}).some(v => v)).length;

  // Add _filled flag so shell filmstrip can show green checkmarks
  const sectionsWithStatus = sections.map(s => ({
    ...s,
    _filled: Object.values(fills[s.id]?.inputs || {}).some(v => v),
  }));

  const topbar = (
    <>
      <button
        onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: t.textMuted, fontSize: 12, fontFamily: t.font,
          padding: 0, whiteSpace: 'nowrap',
        }}
      >
        ← {presentation.name}
      </button>
      <span style={{
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
        padding: '3px 8px', borderRadius: t.r.sm,
        background: 'rgba(139,127,255,0.15)', border: '1px solid rgba(139,127,255,0.3)',
        color: '#c4bbff',
      }}>
        заповнення
      </span>
      <div style={{ flex: 1 }} />
      <span style={{ fontSize: 12, color: t.textMuted }}>
        <span style={{ color: filledCount === sections.length && sections.length > 0 ? '#4ade80' : t.accent }}>
          {filledCount}
        </span>
        {' / '}{sections.length} готово
      </span>
    </>
  );

  return (
    <SlideEditorShell
      sections={sectionsWithStatus}
      activeSectionId={activeSectionId}
      onSectionChange={setActiveSectionId}
      currentInputs={currentInputs}
      topbar={topbar}
      rightPanel={
        activeSection ? (
          <ManagerPanel
            key={activeSection.id}
            section={activeSection}
            currentInputs={currentInputs}
            onInputsChange={(inputs) => handleInputsChange(activeSection.id, inputs)}
          />
        ) : (
          <div style={{ padding: 20, color: t.textMuted, fontSize: 12 }}>
            Немає секцій для заповнення.
          </div>
        )
      }
    />
  );
}

function Spinner() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: t.bg }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}
```

- [ ] **Step 2: Open a presentation fill page in the browser**

Navigate to `/app/<orgSlug>/<projectSlug>/presentations/<id>/fill` (find an existing presentation ID from the project view).

Verify:
- New three-column layout with filmstrip, canvas, and right panel
- Filmstrip shows numbered section thumbs (no "+" button)
- Sections with existing fills show green "✓" in the filmstrip
- Right panel shows ManagerPanel with a greeting listing fields to fill
- Canvas shows the slide rendered with existing fills injected
- Topbar shows fill progress ("N / M готово")

- [ ] **Step 3: Verify fill-from-chat integration**

In the manager chat, type content like: `Заголовок: Q2 2025 Roadmap. Плани: онбординг, A/B форма.`

Verify:
- AI responds with "✓ Заповнено N поля"
- Canvas updates with the filled values
- Switching to another section and back shows the fills are preserved (auto-saved)

- [ ] **Step 4: Verify completed sections show green checkmark**

After filling a section, check its filmstrip thumb shows "✓" with a green border.

- [ ] **Step 5: Commit**

```bash
git add src/pages/PresentationFillPage.jsx
git commit -m "feat: rewrite PresentationFillPage with SlideEditorShell + ManagerPanel"
```
