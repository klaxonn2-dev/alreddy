// src/pages/TemplateBuilder.jsx
import { useState, useEffect, useCallback } from 'react';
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
  const [sectionTabs, setSectionTabs]         = useState({}); // { [sectionId]: 'design' | 'interface' }

  useEffect(() => {
    if (!orgSlug || !projectSlug || !templateSlug) return;
    supabase
      .from('templates')
      .select('id, name, slug, accent, status, version, project_id, projects!inner(slug, organizations!inner(id, slug))')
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

  const handleSlideHtmlChange = useCallback((sectionId, html) => {
    setSections(prev => prev.map(s => s.id === sectionId ? { ...s, slide_html: html } : s));
  }, []);

  const handleSaved = useCallback((sectionId) => {
    supabase
      .from('template_sections')
      .select('id, order_index, name, type, fields_definition, ai_prompt, slide_html, locked_elements')
      .eq('id', sectionId)
      .single()
      .then(({ data }) => {
        if (data) setSections(prev => prev.map(s => s.id === data.id ? data : s));
      });
  }, []);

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
  const orgId         = template.projects?.organizations?.id || null;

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
            orgId={orgId}
            defaultTab={sectionTabs[activeSection.id] || 'design'}
            onTabChange={(tab) => setSectionTabs(prev => ({ ...prev, [activeSection.id]: tab }))}
            onSlideHtmlChange={(html) => handleSlideHtmlChange(activeSection.id, html)}
            onSaved={() => handleSaved(activeSection.id)}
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
