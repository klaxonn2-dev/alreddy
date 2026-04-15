// src/pages/TemplateBuilder.jsx
import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors } from '../tokens';
import SlideEditorShell, { EditorMenuButton } from '../components/SlideEditorShell';
import DesignerPanel from '../components/DesignerPanel';
import SkillsPanel from '../components/SkillsPanel';
import { Lightning } from '@phosphor-icons/react';

export default function TemplateBuilder() {
  const { orgSlug, projectSlug, templateSlug } = useParams();

  const [template, setTemplate]               = useState(null);
  const [sections, setSections]               = useState([]);
  const [activeSectionId, setActiveSectionId] = useState(null);
  const [editingName, setEditingName]         = useState(false);
  const [nameVal, setNameVal]                 = useState('');
  const [loading, setLoading]                 = useState(true);
  const [sectionTabs, setSectionTabs]         = useState({}); // { [sectionId]: 'design' | 'interface' }
  const [showSkills, setShowSkills]           = useState(false);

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
      <EditorMenuButton backUrl={`/app/${orgSlug}/${projectSlug}`} />
      <button
        onClick={() => setShowSkills(s => !s)}
        title="Skills"
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '5px 10px',
          background: showSkills ? t.surface3 : t.surface2,
          border: `1px solid ${showSkills ? t.accent : t.border}`,
          borderRadius: t.r.md,
          cursor: 'pointer', fontFamily: t.font,
          fontSize: 12, fontWeight: 500, color: showSkills ? t.accent : t.textSub,
          transition: t.trans,
        }}
      >
        <Lightning size={13} weight="bold" />
        Skills
      </button>
    </>
  );

  return (
    <>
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
              projectId={template?.project_id}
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
      {showSkills && orgId && template?.project_id && (
        <SkillsPanel
          orgId={orgId}
          projectId={template.project_id}
          presentationId={null}
          onClose={() => setShowSkills(false)}
        />
      )}
    </>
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
