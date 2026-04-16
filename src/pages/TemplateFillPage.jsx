import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors } from '../tokens';

export default function TemplateFillPage() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [template, setTemplate]   = useState(null);
  const [sections, setSections]   = useState([]);
  const [fills, setFills]         = useState({});  // sectionId → fill record
  const [loading, setLoading]     = useState(true);
  const [expandedId, setExpandedId] = useState(null);

  const fetchData = useCallback(async () => {
    if (!orgSlug || !projectSlug || !templateSlug) return;

    const { data: tmpl } = await supabase
      .from('templates')
      .select('id, name, slug, team_configs, project_id, projects!inner(slug, organizations!inner(slug))')
      .eq('slug', templateSlug)
      .eq('projects.slug', projectSlug)
      .eq('projects.organizations.slug', orgSlug)
      .single();

    if (!tmpl) { setLoading(false); return; }
    setTemplate(tmpl);

    const { data: secs } = await supabase
      .from('template_sections')
      .select('id, order_index, name, type, fields_definition, ai_prompt')
      .eq('template_id', tmpl.id)
      .order('order_index');

    if (secs) setSections(secs);

    // Fetch all fills for these sections
    if (secs?.length) {
      const sectionIds = secs.map(s => s.id);
      const { data: fillRows } = await supabase
        .from('section_fills')
        .select('id, template_section_id, team_name, status, inputs, slides, order_index')
        .in('template_section_id', sectionIds);

      if (fillRows) {
        // Map by section_id (latest fill per section)
        const map = {};
        fillRows.forEach(f => { map[f.template_section_id] = f; });
        setFills(map);
      }
    }

    setLoading(false);
  }, [orgSlug, projectSlug, templateSlug]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const allReady = sections.length > 0 &&
    sections.filter(s => s.type === 'dynamic').every(s => fills[s.id]?.status === 'ready');

  if (loading) return <Spinner />;
  if (!template) return <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Not found.</div>;

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 720, margin: '0 auto' }}>
      <BackBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}`)} />

      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
            {template.name}
          </h1>
          <p style={{ fontSize: 13, color: t.textMuted, margin: '4px 0 0' }}>Fill in your section</p>
        </div>
        {allReady && (
          <button
            onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/preview`)}
            style={{
              padding: '9px 18px', background: t.accent, color: t.btnPrimaryText,
              border: 'none', borderRadius: t.r.lg, fontSize: 13,
              fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
            }}
          >
            View assembled →
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sections.map(section => (
          <SectionFillRow
            key={section.id}
            section={section}
            fill={fills[section.id] || null}
            teamConfigs={template.team_configs || []}
            expanded={expandedId === section.id}
            onToggle={() => setExpandedId(expandedId === section.id ? null : section.id)}
            onFillUpdate={(fill) => setFills(prev => ({ ...prev, [section.id]: fill }))}
            user={user}
          />
        ))}
      </div>
    </div>
  );
}

/* ── SectionFillRow ──────────────────────────────────────────── */
function SectionFillRow({ section, fill, teamConfigs, expanded, onToggle, onFillUpdate, user }) {
  const [teamName, setTeamName]   = useState(fill?.team_name || '');
  const [inputs, setInputs]       = useState(fill?.inputs || {});
  const [generating, setGenerating] = useState(fill?.status === 'generating');
  const [error, setError]         = useState('');

  useEffect(() => {
    setTeamName(fill?.team_name || '');
    setInputs(fill?.inputs || {});
    setGenerating(fill?.status === 'generating');
  }, [fill]);

  // Poll for status when generating
  useEffect(() => {
    if (!generating || !fill?.id) return;
    const interval = setInterval(async () => {
      const { data } = await supabase
        .from('section_fills')
        .select('status, slides')
        .eq('id', fill.id)
        .single();
      if (data?.status === 'ready' || data?.status === 'draft') {
        clearInterval(interval);
        setGenerating(false);
        onFillUpdate({ ...fill, ...data });
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [generating, fill?.id]);

  const status = fill?.status || 'empty';

  const saveDraft = async () => {
    if (!teamName.trim()) return;
    let fillRecord = fill;
    if (!fillRecord) {
      const { data } = await supabase
        .from('section_fills')
        .insert({
          template_section_id: section.id,
          team_name: teamName.trim(),
          created_by: user.id,
          inputs,
          status: 'draft',
          order_index: 0,
        })
        .select()
        .single();
      fillRecord = data;
    } else {
      await supabase
        .from('section_fills')
        .update({ team_name: teamName.trim(), inputs, status: 'draft' })
        .eq('id', fillRecord.id);
      fillRecord = { ...fillRecord, team_name: teamName.trim(), inputs };
    }
    onFillUpdate(fillRecord);
    return fillRecord;
  };

  const generate = async () => {
    setError('');
    const fillRecord = await saveDraft();
    if (!fillRecord) return;

    // Set generating status
    await supabase.from('section_fills').update({ status: 'generating' }).eq('id', fillRecord.id);
    onFillUpdate({ ...fillRecord, status: 'generating' });
    setGenerating(true);

    const { error: fnErr } = await supabase.functions.invoke('generate-section', {
      body: { section_fill_id: fillRecord.id },
    });

    if (fnErr) {
      setGenerating(false);
      await supabase.from('section_fills').update({ status: 'draft' }).eq('id', fillRecord.id);
      onFillUpdate({ ...fillRecord, status: 'draft' });
      setError(fnErr.message || 'Generation failed');
    }
    // On success: polling will pick up status = 'ready'
  };

  if (section.type === 'static') {
    return (
      <div style={{
        padding: '14px 16px',
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{section.name}</span>
        <span style={{ fontSize: 11, color: t.textMuted, background: t.surface2, padding: '2px 8px', borderRadius: t.r.sm }}>
          static
        </span>
      </div>
    );
  }

  return (
    <div style={{
      background: t.surface1, border: `1px solid ${t.border}`,
      borderRadius: t.r['2xl'], overflow: 'hidden',
    }}>
      {/* Header */}
      <div
        onClick={onToggle}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 16px', cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{section.name}</span>
        <StatusBadge status={status} generating={generating} />
      </div>

      {/* Expanded fill form */}
      {expanded && (
        <div style={{ borderTop: `1px solid ${t.border}`, padding: '16px' }}>
          {/* Team select */}
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, fontWeight: 500, color: t.textSub, display: 'block', marginBottom: 6 }}>
              Your team
            </label>
            {teamConfigs.length > 0 ? (
              <select
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                style={{
                  width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.md, padding: '8px 10px',
                  fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
                }}
              >
                <option value="">Select team…</option>
                {teamConfigs.map((tc, i) => (
                  <option key={i} value={tc.name}>{tc.name}</option>
                ))}
              </select>
            ) : (
              <input
                value={teamName}
                onChange={e => setTeamName(e.target.value)}
                placeholder="Your team name"
                style={{
                  width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                  borderRadius: t.r.md, padding: '8px 10px',
                  fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            )}
          </div>

          {/* Dynamic fields */}
          {section.fields_definition.map(field => (
            <div key={field.key} style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, fontWeight: 500, color: t.textSub, display: 'block', marginBottom: 6 }}>
                {field.label}
                {field.hint && <span style={{ color: t.textMuted, fontWeight: 400 }}> — {field.hint}</span>}
              </label>
              {field.type === 'text' ? (
                <textarea
                  value={inputs[field.key] || ''}
                  onChange={e => setInputs(prev => ({ ...prev, [field.key]: e.target.value }))}
                  rows={3}
                  style={{
                    width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                    borderRadius: t.r.md, padding: '8px 10px', fontSize: 13,
                    color: t.text, fontFamily: t.font, resize: 'vertical', outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              ) : (
                <input
                  type="url"
                  value={inputs[field.key] || ''}
                  onChange={e => setInputs(prev => ({ ...prev, [field.key]: e.target.value }))}
                  placeholder={field.type === 'url' ? 'https://…' : 'https://image-url…'}
                  style={{
                    width: '100%', background: t.surface2, border: `1px solid ${t.border}`,
                    borderRadius: t.r.md, padding: '8px 10px', fontSize: 13,
                    color: t.text, fontFamily: t.font, outline: 'none', boxSizing: 'border-box',
                  }}
                />
              )}
            </div>
          ))}

          {error && <p style={{ fontSize: 12, color: '#f56565', margin: '0 0 10px' }}>{error}</p>}

          {/* Slides preview when ready */}
          {fill?.status === 'ready' && fill.slides?.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <p style={{ fontSize: 11, color: t.textMuted, margin: '0 0 6px' }}>
                Generated {fill.slides.length} slide{fill.slides.length !== 1 ? 's' : ''}
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {fill.slides.map((slide, i) => (
                  <div key={i} style={{
                    padding: '4px 8px', background: t.surface2,
                    border: `1px solid ${t.border}`, borderRadius: t.r.sm,
                    fontSize: 11, color: t.textSub,
                  }}>
                    {slide.type}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={generate}
              disabled={!teamName.trim() || generating}
              style={{
                padding: '8px 16px', background: (!teamName.trim() || generating) ? t.surface2 : t.accent,
                color: (!teamName.trim() || generating) ? t.textMuted : '#000',
                border: 'none', borderRadius: t.r.lg, fontSize: 13,
                fontWeight: 600, fontFamily: t.font,
                cursor: (!teamName.trim() || generating) ? 'default' : 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              {generating ? (
                <>
                  <InlineSpinner />
                  Generating…
                </>
              ) : fill?.status === 'ready' ? 'Regenerate' : 'Generate'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status, generating }) {
  const effective = generating ? 'generating' : status;
  const map = {
    empty:      { label: 'Empty',      bg: t.surface2,               color: t.textMuted },
    draft:      { label: 'Draft',      bg: 'rgba(255,193,64,0.1)',   color: '#ffc140'   },
    generating: { label: 'Generating', bg: 'rgba(90,168,245,0.1)',   color: '#5aa8f5'   },
    ready:      { label: 'Ready ✓',    bg: 'rgba(168,217,78,0.1)',   color: '#a8d94e'   },
  };
  const style = map[effective] || map.empty;
  return (
    <span style={{
      fontSize: 11, fontWeight: 600, padding: '2px 8px',
      borderRadius: t.r.sm, background: style.bg, color: style.color,
    }}>
      {style.label}
    </span>
  );
}

function InlineSpinner() {
  return (
    <>
      <style>{`@keyframes tfp-spin{to{transform:rotate(360deg)}}`}</style>
      <span style={{
        width: 10, height: 10, borderRadius: '50%',
        border: '1.5px solid rgba(0,0,0,0.2)', borderTopColor: '#000',
        display: 'inline-block', animation: 'tfp-spin 0.7s linear infinite',
      }} />
    </>
  );
}

function Spinner() {
  return (
    <div style={{ padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
    </div>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms',
      }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  );
}
