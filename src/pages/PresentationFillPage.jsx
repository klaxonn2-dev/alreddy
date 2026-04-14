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
  const [orgId, setOrgId]                     = useState(null);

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

      if (orgSlug) {
        supabase.from('organizations').select('id').eq('slug', orgSlug).single()
          .then(({ data: orgData }) => { if (orgData) setOrgId(orgData.id); });
      }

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

  const saveTimers = useRef({}); // per-section timers to prevent cross-section cancellation
  const fillsRef   = useRef(fills);
  useEffect(() => { fillsRef.current = fills; }, [fills]);
  useEffect(() => () => Object.values(saveTimers.current).forEach(clearTimeout), []);

  const saveInputs = useCallback(async (sectionId, inputs) => {
    clearTimeout(saveTimers.current[sectionId]);
    saveTimers.current[sectionId] = setTimeout(async () => {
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
            orgId={orgId}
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
