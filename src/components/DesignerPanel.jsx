// src/components/DesignerPanel.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

const FILL_MODES = ['direct', 'source', 'both'];

/**
 * Right panel for TemplateBuilder.
 * Props:
 *   section           — template_sections row
 *   accentColor       — string hex color
 *   onSlideHtmlChange — (html: string) => void — called when AI generates new HTML
 *   onSaved           — () => void — called after successful DB save
 *   defaultTab        — 'design' | 'interface' — initial tab (for per-section persistence)
 *   onTabChange       — (tab: string) => void — called when user switches tabs
 *
 * Key this component on section.id so state resets when section changes.
 */
export default function DesignerPanel({ section, accentColor, onSlideHtmlChange, onSaved, defaultTab = 'design', onTabChange, orgId, projectId }) {
  const [chatInput, setChatInput]   = useState('');
  const [messages, setMessages]     = useState([]);
  const [slideHtml, setSlideHtml]   = useState(section.slide_html || '');
  const [fieldsDef, setFieldsDef]   = useState(section.fields_definition || []);
  const [locked, setLocked]         = useState(section.locked_elements || []);
  const [busy, setBusy]             = useState(false);
  const [saveStatus, setSaveStatus] = useState(''); // '' | 'saving' | 'saved'
  const chatEndRef = useRef(null);
  const { user } = useAuth();

  const [tab, setTab] = useState(defaultTab);

  const handleTabChange = (newTab) => {
    setTab(newTab);
    onTabChange?.(newTab);
  };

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
        body: { message: msg, existing_html: slideHtml || null, accent_color: accentColor || '#7c3aed', project_id: projectId },
      });

      if (error || !data?.html) {
        setMessages(prev => [...prev, { role: 'assistant', content: 'Не вдалося згенерувати слайд. Спробуй ще раз.' }]);
        return;
      }

      setSlideHtml(data.html);
      setMessages(prev => [...prev, { role: 'assistant', content: '✓ Слайд оновлено' }]);

      // Log token usage (fire-and-forget)
      if (data.usage && orgId) {
        supabase.from('ai_usage').insert({
          org_id: orgId,
          user_id: user?.id ?? null,
          model: 'claude-sonnet-4-6',
          input_tokens: data.usage.input_tokens || 0,
          output_tokens: data.usage.output_tokens || 0,
        }).then(() => {});
      }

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
        handleTabChange('interface');
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Помилка мережі. Спробуй ще раз.' }]);
    } finally {
      setBusy(false);
    }
  };

  const saveSlide = async () => {
    setSaveStatus('saving');
    // Save HTML and current field config together so nothing is lost if user never visits Поля tab
    const { error } = await supabase.from('template_sections')
      .update({ slide_html: slideHtml, fields_definition: fieldsDef, locked_elements: locked })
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
          <button key={tabId} onClick={() => handleTabChange(tabId)} style={{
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
