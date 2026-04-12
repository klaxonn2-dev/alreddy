// src/pages/PresentationFillPage.jsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors } from '../tokens';

export default function PresentationFillPage() {
  const { orgSlug, projectSlug, presentationId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [presentation, setPresentation] = useState(null);
  const [sections, setSections]         = useState([]);
  const [fills, setFills]               = useState({}); // sectionId → fill record
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [loading, setLoading]           = useState(true);
  const [saveStatus, setSaveStatus]     = useState(''); // '' | 'saving' | 'saved'

  // Load everything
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
        .select('id, order_index, name, type, fields_definition, ai_prompt')
        .eq('template_id', pres.template_id)
        .order('order_index');

      const sections = secs || [];
      setSections(sections);

      if (sections.length) {
        const { data: fillRows } = await supabase
          .from('section_fills')
          .select('id, template_section_id, team_name, status, inputs, slides, order_index')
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
  const fillsRef = useRef(fills);
  useEffect(() => { fillsRef.current = fills; }, [fills]);

  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const saveInputs = useCallback(async (sectionId, inputs) => {
    clearTimeout(saveTimer.current);
    setSaveStatus('saving');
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
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(''), 2000);
    }, 800);
  }, [presentationId, user]);

  const handleFieldChange = useCallback((sectionId, fieldKey, value) => {
    const currentInputs = fillsRef.current[sectionId]?.inputs || {};
    const newInputs = { ...currentInputs, [fieldKey]: value };
    saveInputs(sectionId, newInputs);
    setFills(prev => {
      const fill = prev[sectionId];
      return {
        ...prev,
        [sectionId]: fill
          ? { ...fill, inputs: newInputs }
          : { template_section_id: sectionId, inputs: newInputs, status: 'draft' },
      };
    });
  }, [saveInputs]);

  const activeSection = sections[activeSectionIdx] || null;

  if (loading) return <Spinner />;
  if (!presentation) {
    return (
      <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Presentation not found.</div>
    );
  }

  const color = accentColors[presentation.templates?.accent] || t.accent;

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100vh',
      background: t.bg, fontFamily: t.font, color: t.text, overflow: 'hidden',
    }}>
      {/* Topbar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '0 20px', height: 46, flexShrink: 0,
        background: t.surface1, borderBottom: `1px solid ${t.border}`,
      }}>
        <button
          onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 12, color: t.textMuted, fontFamily: t.font, padding: '4px 0',
          }}
        >
          ← {presentation.name}
        </button>
        <div style={{ flex: 1 }} />
        {saveStatus === 'saving' && (
          <span style={{ fontSize: 11, color: t.textMuted }}>Saving…</span>
        )}
        {saveStatus === 'saved' && (
          <span style={{ fontSize: 11, color: '#68d391' }}>✓ Saved</span>
        )}
        <span style={{
          fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em',
          padding: '3px 8px', borderRadius: t.r.sm,
          background: 'rgba(139,127,255,0.15)', border: '1px solid rgba(139,127,255,0.3)',
          color: '#c4bbff',
        }}>
          Fill mode
        </span>
      </div>

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* Left — section thumbnails */}
        <div style={{
          width: 88, flexShrink: 0,
          background: t.surface1, borderRight: `1px solid ${t.border}`,
          padding: '12px 8px', display: 'flex', flexDirection: 'column',
          gap: 8, overflowY: 'auto',
        }}>
          {sections.map((sec, idx) => {
            const fill = fills[sec.id];
            const inputCount = Object.keys(fill?.inputs || {}).filter(k => fill.inputs[k]).length;
            const totalFields = (sec.fields_definition || []).length;
            const isFilled = totalFields > 0 && inputCount >= totalFields;
            const hasAny   = inputCount > 0;
            const isActive = idx === activeSectionIdx;

            return (
              <SectionThumb
                key={sec.id}
                label={idx + 1}
                name={sec.name}
                color={color}
                isActive={isActive}
                isFilled={isFilled}
                hasAny={hasAny}
                onClick={() => setActiveSectionIdx(idx)}
              />
            );
          })}
        </div>

        {/* Center — slide canvas */}
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: t.bg, padding: 32, overflow: 'visible',
        }}>
          {activeSection ? (
            <SlideCanvas
              section={activeSection}
              fill={fills[activeSection.id] || null}
              color={color}
              onFieldChange={(key, val) => handleFieldChange(activeSection.id, key, val)}
            />
          ) : (
            <div style={{ color: t.textMuted, fontSize: 13 }}>No sections in this template.</div>
          )}
        </div>

        {/* Right panel */}
        <div style={{
          width: 200, flexShrink: 0,
          background: t.surface1, borderLeft: `1px solid ${t.border}`,
          padding: 16, display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto',
        }}>
          {/* Section progress */}
          <div>
            <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: t.textMuted, margin: '0 0 8px' }}>Sections</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {sections.map((sec, idx) => {
                const fill = fills[sec.id];
                const inputCount = Object.keys(fill?.inputs || {}).filter(k => fill.inputs[k]).length;
                const totalFields = (sec.fields_definition || []).length;
                const isFilled = totalFields > 0 && inputCount >= totalFields;
                const isActive = idx === activeSectionIdx;

                return (
                  <button
                    key={sec.id}
                    onClick={() => setActiveSectionIdx(idx)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      background: isActive ? 'rgba(139,127,255,0.08)' : 'none',
                      border: 'none', borderRadius: t.r.md,
                      padding: '5px 8px', cursor: 'pointer',
                      textAlign: 'left', fontFamily: t.font,
                    }}
                  >
                    <div style={{
                      width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                      background: isFilled ? '#68d391' : isActive ? color : t.border,
                    }} />
                    <span style={{
                      fontSize: 12,
                      color: isActive ? '#c4bbff' : t.textSub,
                      fontWeight: isActive ? 600 : 400,
                    }}>
                      {sec.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hint */}
          {activeSection?.ai_prompt && (
            <div style={{
              background: 'rgba(139,127,255,0.08)', border: '1px solid rgba(139,127,255,0.2)',
              borderRadius: t.r.lg, padding: 10,
            }}>
              <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(139,127,255,0.6)', margin: '0 0 4px' }}>Hint</p>
              <p style={{ fontSize: 11, color: 'rgba(139,127,255,0.8)', lineHeight: 1.5, margin: 0 }}>
                {activeSection.ai_prompt}
              </p>
            </div>
          )}

          {/* Navigation */}
          <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
            <button
              onClick={() => setActiveSectionIdx(i => Math.max(0, i - 1))}
              disabled={activeSectionIdx === 0}
              style={{
                flex: 1, padding: '6px', background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, fontSize: 11, color: t.textSub,
                cursor: activeSectionIdx === 0 ? 'default' : 'pointer',
                fontFamily: t.font, opacity: activeSectionIdx === 0 ? 0.4 : 1,
              }}
            >
              ← Prev
            </button>
            <button
              onClick={() => setActiveSectionIdx(i => Math.min(sections.length - 1, i + 1))}
              disabled={activeSectionIdx === sections.length - 1}
              style={{
                flex: 1, padding: '6px',
                background: activeSectionIdx === sections.length - 1 ? t.surface2 : 'rgba(139,127,255,0.15)',
                border: `1px solid ${activeSectionIdx === sections.length - 1 ? t.border : 'rgba(139,127,255,0.3)'}`,
                borderRadius: t.r.md, fontSize: 11,
                color: activeSectionIdx === sections.length - 1 ? t.textSub : '#c4bbff',
                fontWeight: 600,
                cursor: activeSectionIdx === sections.length - 1 ? 'default' : 'pointer',
                fontFamily: t.font, opacity: activeSectionIdx === sections.length - 1 ? 0.4 : 1,
              }}
            >
              Next →
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

/* ── SectionThumb ───────────────────────────────────────────── */
function SectionThumb({ label, name, color, isActive, isFilled, hasAny, onClick }) {
  return (
    <button
      onClick={onClick}
      title={name}
      style={{
        width: 72, height: 41, flexShrink: 0,
        background: isActive ? `${color}18` : '#1c1c2e',
        border: `1.5px solid ${isActive ? color : isFilled ? 'rgba(104,211,145,0.5)' : 'rgba(255,255,255,0.08)'}`,
        borderRadius: 4, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        position: 'relative', fontFamily: t.font,
      }}
    >
      <span style={{ fontSize: 10, color: isActive ? color : 'rgba(255,255,255,0.3)', fontWeight: 600 }}>
        {label}
      </span>
      {isFilled && (
        <span style={{ position: 'absolute', top: 2, right: 3, fontSize: 8, color: '#68d391' }}>✓</span>
      )}
      {hasAny && !isFilled && (
        <span style={{ position: 'absolute', top: 3, right: 4, width: 4, height: 4, borderRadius: '50%', background: color, opacity: 0.7 }} />
      )}
    </button>
  );
}

/* ── SlideCanvas ───────────────────────────────────────────── */
function SlideCanvas({ section, fill, color, onFieldChange }) {
  const fields = section.fields_definition || [];
  const inputs = fill?.inputs || {};

  return (
    <div style={{
      width: '100%', maxWidth: 720,
      aspectRatio: '16 / 9',
      background: '#1a1a2e',
      borderRadius: 10,
      border: '1px solid rgba(255,255,255,0.1)',
      boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
      position: 'relative',
      overflow: 'visible',
      display: 'flex', flexDirection: 'column',
      padding: '5% 6%',
      gap: '3%',
    }}>
      {/* Section name as eyebrow */}
      <div style={{
        fontSize: 'clamp(9px, 1.2vw, 12px)', fontWeight: 700,
        color: color, textTransform: 'uppercase', letterSpacing: '0.08em',
      }}>
        {section.name}
      </div>

      {/* Fields */}
      {fields.length === 0 ? (
        <div style={{ fontSize: 'clamp(11px, 1.5vw, 14px)', color: 'rgba(255,255,255,0.3)' }}>
          This section has no fields.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5%', flex: 1 }}>
          {fields.map((field) => (
            <FieldSlot
              key={field.key}
              field={field}
              value={inputs[field.key] || ''}
              color={color}
              onChange={(val) => onFieldChange(field.key, val)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── FieldSlot ─────────────────────────────────────────────── */
function FieldSlot({ field, value, color, onChange }) {
  const [hov, setHov] = useState(false);
  const [open, setOpen] = useState(false);
  const slotRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  // Close popover when clicking outside
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (slotRef.current && !slotRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const isEmpty = !value;
  const isTitle = field.type === 'text' && (!field.label || field.label.toLowerCase().includes('title') || field.label.toLowerCase().includes('name'));

  return (
    <div
      ref={slotRef}
      style={{ position: 'relative' }}
    >
      {/* The "slide element" — looks like real slide content */}
      <div
        onClick={() => setOpen(true)}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          cursor: 'pointer',
          borderRadius: 5,
          padding: '4px 6px',
          border: `1px solid ${hov || open ? `${color}60` : 'transparent'}`,
          background: open ? `${color}0d` : hov ? `${color}08` : 'transparent',
          transition: 'border-color 150ms ease, background 150ms ease',
        }}
      >
        {isEmpty ? (
          <span style={{
            fontSize: isTitle ? 'clamp(14px, 2.2vw, 22px)' : 'clamp(10px, 1.4vw, 13px)',
            fontWeight: isTitle ? 700 : 400,
            color: 'rgba(255,255,255,0.18)',
            fontStyle: 'italic',
          }}>
            {field.hint || field.label || field.key}…
          </span>
        ) : (
          <span style={{
            fontSize: isTitle ? 'clamp(14px, 2.2vw, 22px)' : 'clamp(10px, 1.4vw, 13px)',
            fontWeight: isTitle ? 700 : 400,
            color: isTitle ? '#fff' : 'rgba(255,255,255,0.7)',
            lineHeight: 1.35,
          }}>
            {value}
          </span>
        )}
      </div>

      {/* Floating input popover */}
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 50,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.lg, padding: 12,
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          minWidth: 280,
        }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: t.textSub, margin: '0 0 8px' }}>
            {field.label || field.key}
          </p>
          {field.type === 'image' ? (
            <input
              ref={inputRef}
              type="url"
              placeholder="Image URL…"
              value={value}
              onChange={e => onChange(e.target.value)}
              style={{
                width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '8px 10px',
                fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none', boxSizing: 'border-box',
              }}
            />
          ) : (
            <textarea
              ref={inputRef}
              value={value}
              onChange={e => onChange(e.target.value)}
              placeholder={field.hint || `Enter ${field.label || field.key}…`}
              rows={isTitle ? 1 : 3}
              style={{
                width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '8px 10px',
                fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
                resize: 'none', lineHeight: 1.5, boxSizing: 'border-box',
              }}
            />
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button
              onClick={() => setOpen(false)}
              style={{
                padding: '5px 12px', background: t.accent, color: t.btnPrimaryText,
                border: 'none', borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
                fontFamily: t.font, cursor: 'pointer',
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Spinner ────────────────────────────────────────────────── */
function Spinner() {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
        animation: 'spin 0.7s linear infinite',
      }} />
    </div>
  );
}
