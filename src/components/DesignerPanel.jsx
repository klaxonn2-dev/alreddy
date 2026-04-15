// src/components/DesignerPanel.jsx
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import SlideChat from './SlideChat';

const FILL_MODES = ['direct', 'source', 'both'];

export default function DesignerPanel({
  section, accentColor, onSlideHtmlChange, onSaved,
  defaultTab = 'design', onTabChange, orgId, projectId,
}) {
  const { user } = useAuth();
  const [slideHtml,   setSlideHtml]   = useState(section.slide_html || '');
  const [fieldsDef,   setFieldsDef]   = useState(section.fields_definition || []);
  const [locked,      setLocked]      = useState(section.locked_elements || []);
  const [saveStatus,  setSaveStatus]  = useState('');
  const [tab,         setTab]         = useState(defaultTab);
  const [isStreaming, setIsStreaming] = useState(false);

  const handleTabChange = (newTab) => { setTab(newTab); onTabChange?.(newTab); };

  useEffect(() => { onSlideHtmlChange?.(slideHtml); }, [slideHtml]);

  const handleHtmlUpdate = async (html, usage) => {
    setSlideHtml(html);

    if (usage && orgId) {
      supabase.from('ai_usage').insert({
        org_id: orgId, user_id: user?.id ?? null,
        model: 'claude-sonnet-4-6',
        input_tokens: usage.input_tokens ?? 0,
        output_tokens: usage.output_tokens ?? 0,
      }).then(() => {});
    }

    const { data: ifData } = await supabase.functions.invoke('generate-fill-interface', {
      body: { html },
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
      handleTabChange('interface');
    }
  };

  const saveSlide = async () => {
    setSaveStatus('saving');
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

  const name = user?.user_metadata?.full_name?.split(' ')[0] || '';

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
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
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
            <div style={{ padding: '0 10px 10px', flexShrink: 0 }}>
              <button onClick={saveSlide} style={{
                width: '100%', padding: '8px 0',
                background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.lg, fontSize: 12, color: t.textSub,
                fontFamily: t.font, cursor: 'pointer',
              }}>
                Зберегти слайд
              </button>
            </div>
          )}
        </div>
      )}

      {/* Fields tab — UNCHANGED from original */}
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
                    <span style={{ fontSize: 10, fontFamily: 'monospace', color: t.accent, minWidth: 60 }}>{field.key}</span>
                    <span style={{ fontSize: 9, color: t.textMuted, background: t.surface3, padding: '2px 5px', borderRadius: 3 }}>{field.type}</span>
                    <input value={field.label} onChange={e => updateField(idx, { label: e.target.value })}
                      style={{ flex: 1, minWidth: 60, background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '4px 8px', fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none' }}
                      placeholder="Назва поля" />
                    <select value={field.fill_mode || 'both'} onChange={e => updateField(idx, { fill_mode: e.target.value })}
                      style={{ background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '4px 6px', fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none' }}>
                      {FILL_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <button onClick={() => toggleLock(field.key)}
                      style={{ width: 26, height: 26, borderRadius: t.r.sm, background: isLocked ? t.accentDim : t.surface3, border: `1px solid ${isLocked ? t.accent : t.border}`, cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {isLocked ? '🔒' : '🔓'}
                    </button>
                  </div>
                  <input value={field.hint || ''} onChange={e => updateField(idx, { hint: e.target.value })}
                    placeholder="Підказка для менеджера (необов'язково)"
                    style={{ background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '4px 8px', fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none', width: '100%', boxSizing: 'border-box' }} />
                  {field.type === 'text' && (field.fill_mode === 'source' || field.fill_mode === 'both') && (
                    <textarea value={field.ai_prompt || ''} onChange={e => updateField(idx, { ai_prompt: e.target.value })}
                      placeholder="AI-промпт для Confluence-екстракції" rows={2}
                      style={{ background: t.surface1, border: `1px solid ${t.border}`, borderRadius: t.r.sm, padding: '6px 8px', fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none', width: '100%', resize: 'vertical', boxSizing: 'border-box' }} />
                  )}
                </div>
              );
            })
          )}
          {fieldsDef.length > 0 && (
            <button onClick={saveInterface} style={{
              padding: '9px 0', background: t.accent, color: t.btnPrimaryText,
              border: 'none', borderRadius: t.r.lg, fontSize: 13, fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
            }}>Зберегти поля</button>
          )}
        </div>
      )}
    </div>
  );
}
