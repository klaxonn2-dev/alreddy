// src/components/SectionEditor.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';
import { injectFills } from '../lib/injectFills';
import SlideChat from './SlideChat';
import { useAuth } from '../context/AuthContext';

const FILL_MODES = ['direct', 'source', 'both'];

export default function SectionEditor({ section, accentColor, onSaved, projectId, orgId }) {
  const { user } = useAuth();
  const [tab,         setTab]         = useState('design');
  const [slideHtml,   setSlideHtml]   = useState(section.slide_html || '');
  const [fieldsDef,   setFieldsDef]   = useState(section.fields_definition || []);
  const [locked,      setLocked]      = useState(section.locked_elements || []);
  const [saveStatus,  setSaveStatus]  = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const previewRef  = useRef(null);
  const [previewScale, setPreviewScale] = useState(1);

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setPreviewScale(entry.contentRect.width / 1280);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleHtmlUpdate = async (html, usage) => {
    setSlideHtml(html);

    if (usage && orgId) {
      supabase.from('ai_usage').insert({
        org_id: orgId, user_id: user?.id ?? null,
        model: 'claude-sonnet-4-6',
        input_tokens:  usage.input_tokens  ?? 0,
        output_tokens: usage.output_tokens ?? 0,
      }).then(() => {});
    }

    const { data: ifData, error: ifError } = await supabase.functions.invoke('generate-fill-interface', {
      body: { html },
    });
    if (!ifError && ifData?.fields_definition) {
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
    }
  };

  const saveSlide = async () => {
    setSaveStatus('saving');
    const { error } = await supabase.from('template_sections').update({ slide_html: slideHtml }).eq('id', section.id);
    if (error) { setSaveStatus(''); return; }
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus(''), 2000);
    onSaved?.();
  };

  const saveInterface = async () => {
    setSaveStatus('saving');
    const { error } = await supabase.from('template_sections')
      .update({ fields_definition: fieldsDef, locked_elements: locked }).eq('id', section.id);
    if (error) { setSaveStatus(''); return; }
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus(''), 2000);
    onSaved?.();
  };

  const updateField = (idx, patch) =>
    setFieldsDef(prev => prev.map((f, i) => i === idx ? { ...f, ...patch } : f));

  const toggleLock = (key) =>
    setLocked(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  const iframeSrc = slideHtml ? injectFills(slideHtml, {}) : '';
  const name = user?.user_metadata?.full_name?.split(' ')[0] || '';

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

      {tab === 'design' && (
        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 12 }}>

          {/* Chat panel */}
          <div style={{ height: 360, display: 'flex', flexDirection: 'column', background: t.surface1, borderRadius: t.r.lg, border: `1px solid ${t.border}`, overflow: 'hidden' }}>
            <SlideChat
              key={section.id}
              sectionId={section.id}
              existingHtml={slideHtml}
              accentColor={accentColor}
              projectId={projectId}
              orgId={orgId}
              userName={name}
              onHtmlUpdate={handleHtmlUpdate}
              onStreamingChange={setIsStreaming}
            />
            {slideHtml && (
              <div style={{ padding: '0 10px 8px', flexShrink: 0 }}>
                <button onClick={saveSlide} style={{
                  width: '100%', padding: '7px 0',
                  background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.lg, fontSize: 11, color: t.textSub,
                  fontFamily: t.font, cursor: 'pointer',
                }}>Зберегти слайд</button>
              </div>
            )}
          </div>

          {/* Slide preview with skeleton overlay */}
          <div ref={previewRef} style={{
            background: '#090910', borderRadius: t.r.lg,
            border: `1px solid ${t.border}`, overflow: 'hidden',
            aspectRatio: '16/9', position: 'relative',
          }}>
            {/* Skeleton overlay while streaming */}
            {isStreaming && (
              <div style={{
                position: 'absolute', inset: 0, background: '#090910',
                zIndex: 2, display: 'flex', flexDirection: 'column',
                gap: 12, padding: 24, justifyContent: 'center',
                overflow: 'hidden',
              }}>
                {[80, 45, 62, 38].map((w, i) => (
                  <div key={i} style={{
                    height: i === 0 ? 28 : 14, width: `${w}%`,
                    background: '#1a1a1a', borderRadius: 6, position: 'relative', overflow: 'hidden',
                  }}>
                    <div style={{
                      position: 'absolute', inset: 0,
                      background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,.04) 50%, transparent 100%)',
                      animation: 'scShimmer 1.4s linear infinite',
                    }} />
                  </div>
                ))}
              </div>
            )}

            {iframeSrc ? (
              <iframe
                sandbox=""
                srcDoc={iframeSrc}
                style={{
                  position: 'absolute', top: 0, left: 0,
                  width: 1280, height: 720, border: 'none',
                  transformOrigin: 'top left',
                  transform: `scale(${previewScale})`,
                  opacity: isStreaming ? 0 : 1,
                  transition: 'opacity 250ms cubic-bezier(0.23,1,0.32,1)',
                }}
                title="Slide preview"
              />
            ) : !isStreaming && (
              <p style={{ fontSize: 11, color: t.textMuted }}>Прев'ю з'явиться після генерації</p>
            )}
          </div>
        </div>
      )}

      {/* Fill interface tab — UNCHANGED from original */}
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
                    <span style={{ fontSize: 10, fontFamily: 'monospace', color: t.accent, minWidth: 80 }}>{field.key}</span>
                    <span style={{ fontSize: 9, color: t.textMuted, background: t.surface3, padding: '2px 5px', borderRadius: 3 }}>{field.type}</span>
                    <input value={field.label} onChange={e => updateField(idx, { label: e.target.value })}
                      style={{ flex: 1, background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '4px 8px', fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none' }}
                      placeholder="Назва поля" />
                    <select value={field.fill_mode || 'both'} onChange={e => updateField(idx, { fill_mode: e.target.value })}
                      style={{ background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '4px 8px', fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none' }}>
                      {FILL_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <button onClick={() => toggleLock(field.key)}
                      style={{ width: 28, height: 28, borderRadius: t.r.sm, background: isLocked ? t.accentDim : t.surface3, border: `1px solid ${isLocked ? t.accent : t.border}`, cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {isLocked ? '🔒' : '🔓'}
                    </button>
                  </div>
                  <input value={field.hint || ''} onChange={e => updateField(idx, { hint: e.target.value })}
                    placeholder="Підказка для менеджера (необов'язково)"
                    style={{ background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '4px 8px', fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none', width: '100%' }} />
                  {field.type === 'text' && (field.fill_mode === 'source' || field.fill_mode === 'both') && (
                    <textarea value={field.ai_prompt || ''} onChange={e => updateField(idx, { ai_prompt: e.target.value })}
                      placeholder="AI-промпт: що витягнути з Confluence для цього поля" rows={2}
                      style={{ background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '6px 8px', fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none', width: '100%', resize: 'vertical' }} />
                  )}
                </div>
              );
            })
          )}
          {fieldsDef.length > 0 && (
            <button onClick={saveInterface} style={{
              padding: '9px 0', background: t.accent, color: t.btnPrimaryText,
              border: 'none', borderRadius: t.r.lg, fontSize: 13, fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
            }}>Зберегти fill-інтерфейс</button>
          )}
        </div>
      )}
    </div>
  );
}
