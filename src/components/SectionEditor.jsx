// src/components/SectionEditor.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';
import { injectFills } from '../lib/injectFills';

const FILL_MODES = ['direct', 'source', 'both'];

export default function SectionEditor({ section, accentColor, onSaved, projectId }) {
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

      // Auto-generate fill interface from new HTML
      const { data: ifData, error: ifError } = await supabase.functions.invoke('generate-fill-interface', {
        body: { html: data.html },
      });
      if (ifError || !ifData?.fields_definition) {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: 'Слайд збережено, але fill-інтерфейс не вдалось згенерувати. Перейди на вкладку Fill-інтерфейс пізніше.',
        }]);
      } else {
        setFieldsDef(prev => {
          const prevMap = Object.fromEntries(prev.map(f => [f.key, f]));
          return ifData.fields_definition.map(newField =>
            prevMap[newField.key]
              ? { ...newField, ...prevMap[newField.key] }
              : newField
          );
        });
        setLocked(prev => {
          const newKeys = new Set(ifData.fields_definition.map(f => f.key));
          return prev.filter(k => newKeys.has(k));
        });
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Помилка мережі. Спробуй ще раз.' }]);
    } finally {
      setBusy(false);
    }
  };

  // ── Save slide HTML ───────────────────────────────────────────────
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

  // ── Save fill interface ───────────────────────────────────────────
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
