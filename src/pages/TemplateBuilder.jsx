import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  DndContext, closestCenter, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, verticalListSortingStrategy, useSortable, arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors, accentBg } from '../tokens';
import SectionEditor from '../components/SectionEditor';

const ACCENTS = ['coral', 'lime', 'blue', 'violet', 'pink'];
const FIELD_TYPES = ['text', 'url', 'image'];

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function TemplateBuilder() {
  const { orgSlug, projectSlug, templateSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [template, setTemplate]   = useState(null);
  const [sections, setSections]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [nameVal, setNameVal]     = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [showTeams, setShowTeams] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor));

  // Fetch template + sections
  useEffect(() => {
    if (!orgSlug || !projectSlug || !templateSlug) return;
    supabase
      .from('templates')
      .select('id, name, slug, accent, team_configs, project_id, projects!inner(slug, organizations!inner(slug))')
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
          .select('id, order_index, name, type, fields_definition, ai_prompt')
          .eq('template_id', data.id)
          .order('order_index');
      })
      .then(res => {
        if (res?.data) setSections(res.data);
        setLoading(false);
      });
  }, [orgSlug, projectSlug, templateSlug]);

  // Rename template
  const saveName = async () => {
    const trimmed = nameVal.trim();
    if (!trimmed || trimmed === template.name) { setEditingName(false); return; }
    await supabase.from('templates').update({ name: trimmed }).eq('id', template.id);
    setTemplate(prev => ({ ...prev, name: trimmed }));
    setEditingName(false);
  };

  // Add section
  const addSection = async () => {
    const newSection = {
      template_id: template.id,
      order_index: sections.length,
      name: 'New section',
      type: 'dynamic',
      fields_definition: [],
      ai_prompt: '',
    };
    const { data } = await supabase.from('template_sections').insert(newSection).select().single();
    if (data) {
      setSections(prev => [...prev, data]);
      setExpandedId(data.id);
    }
  };

  // Delete section
  const deleteSection = async (id) => {
    await supabase.from('template_sections').delete().eq('id', id);
    setSections(prev => prev.filter(s => s.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  // Save section changes
  const saveSection = async (id, patch) => {
    await supabase.from('template_sections').update(patch).eq('id', id);
    setSections(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  };

  // Drag end — reorder sections
  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = sections.findIndex(s => s.id === active.id);
    const newIdx = sections.findIndex(s => s.id === over.id);
    const reordered = arrayMove(sections, oldIdx, newIdx);
    setSections(reordered);
    await Promise.all(
      reordered.map((s, i) =>
        supabase.from('template_sections').update({ order_index: i }).eq('id', s.id)
      )
    );
  };

  // Save team configs
  const saveTeamConfigs = async (configs) => {
    await supabase.from('templates').update({ team_configs: configs }).eq('id', template.id);
    setTemplate(prev => ({ ...prev, team_configs: configs }));
  };

  if (loading) return <Spinner />;
  if (!template) return (
    <div style={{ padding: 40, color: t.textMuted, fontFamily: t.font }}>Template not found.</div>
  );

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 720, margin: '0 auto' }}>
      {/* Back */}
      <BackBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)} />

      {/* Template name */}
      <div style={{ marginBottom: 32 }}>
        {editingName ? (
          <input
            autoFocus
            value={nameVal}
            onChange={e => setNameVal(e.target.value)}
            onBlur={saveName}
            onKeyDown={e => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false); }}
            style={{
              background: 'transparent', border: 'none', borderBottom: `1px solid ${t.accent}`,
              fontSize: 24, fontWeight: 700, color: t.text, fontFamily: t.font,
              letterSpacing: '-0.03em', outline: 'none', width: '100%',
            }}
          />
        ) : (
          <h1
            onClick={() => setEditingName(true)}
            style={{
              fontSize: 24, fontWeight: 700, color: t.text, margin: 0,
              letterSpacing: '-0.03em', cursor: 'text',
            }}
            title="Click to rename"
          >
            {template.name}
          </h1>
        )}
        {/* Publish status + button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <span style={{
            fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: template?.status === 'published' ? '#4ade80' : t.textMuted,
            background: template?.status === 'published' ? '#1a2e1a' : t.surface2,
            border: `1px solid ${template?.status === 'published' ? '#2d5a2d' : t.border}`,
            padding: '3px 8px', borderRadius: 4,
          }}>
            {template?.status === 'published' ? `✓ Published v${template.version}` : 'Draft'}
          </span>
          {template?.status !== 'published' && (
            <button
              onClick={async () => {
                const hasSections = sections.some(s => s.slide_html);
                if (!hasSections) {
                  alert('Додайте хоча б одну секцію зі слайдом перед публікацією.');
                  return;
                }
                const { data } = await supabase
                  .from('templates')
                  .update({ status: 'published', version: (template.version || 1) + 1 })
                  .eq('id', template.id)
                  .select('status, version')
                  .single();
                if (data) setTemplate(prev => ({ ...prev, ...data }));
              }}
              style={{
                padding: '5px 14px', background: t.accent,
                color: t.btnPrimaryText, border: 'none',
                borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
                fontFamily: t.font, cursor: 'pointer',
              }}
            >
              Опублікувати
            </button>
          )}
          {template?.status === 'published' && (
            <button
              onClick={async () => {
                const { data } = await supabase
                  .from('templates')
                  .update({ status: 'draft' })
                  .eq('id', template.id)
                  .select('status')
                  .single();
                if (data) setTemplate(prev => ({ ...prev, ...data }));
              }}
              style={{
                padding: '5px 12px', background: 'none',
                color: t.textMuted, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, fontSize: 11,
                fontFamily: t.font, cursor: 'pointer',
              }}
            >
              Повернути в draft
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <ActionBtn onClick={() => setShowTeams(v => !v)}>
            {showTeams ? 'Hide teams' : `Teams (${(template.team_configs || []).length})`}
          </ActionBtn>
          <ActionBtn
            primary
            onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${templateSlug}/fill`)}
          >
            Open fill page →
          </ActionBtn>
        </div>
      </div>

      {/* Teams panel */}
      {showTeams && (
        <TeamsPanel
          configs={template.team_configs || []}
          onSave={saveTeamConfigs}
        />
      )}

      {/* Sections */}
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: t.textSub }}>
          Sections ({sections.length})
        </span>
        <ActionBtn primary onClick={addSection}>+ Add section</ActionBtn>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sections.map(s => s.id)} strategy={verticalListSortingStrategy}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sections.map(section => (
              <SortableSection
                key={section.id}
                section={section}
                expanded={expandedId === section.id}
                onToggle={() => setExpandedId(expandedId === section.id ? null : section.id)}
                onSave={(patch) => saveSection(section.id, patch)}
                onDelete={() => deleteSection(section.id)}
                template={template}
                setSections={setSections}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {sections.length === 0 && (
        <div style={{
          padding: '32px', textAlign: 'center',
          background: t.surface1, border: `1px dashed ${t.border}`,
          borderRadius: t.r['2xl'], color: t.textMuted, fontSize: 13,
        }}>
          No sections yet. Add your first section to get started.
        </div>
      )}
    </div>
  );
}

/* ── SortableSection ─────────────────────────────────────────── */
function SortableSection({ section, expanded, onToggle, onSave, onDelete, template, setSections }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: section.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const [localSection, setLocalSection] = useState(section);

  useEffect(() => { setLocalSection(section); }, [section]);

  const save = () => onSave({
    name:              localSection.name,
    type:              localSection.type,
    ai_prompt:         localSection.ai_prompt,
    fields_definition: localSection.fields_definition,
  });

  const addField = () => {
    setLocalSection(prev => ({
      ...prev,
      fields_definition: [
        ...prev.fields_definition,
        { key: `field_${Date.now()}`, label: 'New field', type: 'text', hint: '' },
      ],
    }));
  };

  const updateField = (index, patch) => {
    setLocalSection(prev => ({
      ...prev,
      fields_definition: prev.fields_definition.map((f, i) => i === index ? { ...f, ...patch } : f),
    }));
  };

  const removeField = (index) => {
    setLocalSection(prev => ({
      ...prev,
      fields_definition: prev.fields_definition.filter((_, i) => i !== index),
    }));
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], overflow: 'hidden',
      }}>
        {/* Header row */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '12px 16px', cursor: 'pointer',
        }}>
          {/* Drag handle */}
          <span
            {...attributes} {...listeners}
            style={{ color: t.textMuted, fontSize: 14, cursor: 'grab', userSelect: 'none', flexShrink: 0 }}
          >
            ⠿
          </span>

          <div style={{ flex: 1 }} onClick={onToggle}>
            <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{section.name}</span>
            <TypeBadge type={section.type} />
          </div>

          <button
            onClick={onDelete}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: t.textMuted, fontSize: 18, lineHeight: 1, padding: '0 4px',
              flexShrink: 0,
            }}
            title="Delete section"
          >
            ×
          </button>
        </div>

        {/* Expanded edit form */}
        {expanded && (
          <div style={{ padding: '0 16px 16px', borderTop: `1px solid ${t.border}`, paddingTop: 16 }}>
            <SectionEditor
              section={section}
              accentColor={template?.accent || '#7c3aed'}
              onSaved={() => {
                // Refresh the section from DB to reflect saved changes
                supabase
                  .from('template_sections')
                  .select('*')
                  .eq('id', section.id)
                  .single()
                  .then(({ data }) => {
                    if (data) setSections(prev => prev.map(s => s.id === data.id ? data : s));
                  });
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ── TeamsPanel ──────────────────────────────────────────────── */
function TeamsPanel({ configs, onSave }) {
  const [local, setLocal] = useState(configs);

  useEffect(() => { setLocal(configs); }, [configs]);

  const addTeam = () => setLocal(prev => [
    ...prev,
    { name: 'Team name', accent: 'coral', cover_url: '' },
  ]);

  const updateTeam = (i, patch) =>
    setLocal(prev => prev.map((c, idx) => idx === i ? { ...c, ...patch } : c));

  const removeTeam = (i) =>
    setLocal(prev => prev.filter((_, idx) => idx !== i));

  return (
    <div style={{
      marginBottom: 24, background: t.surface1,
      border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
      padding: '16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: t.text }}>Teams</span>
        <ActionBtn onClick={addTeam}>+ Add team</ActionBtn>
      </div>

      {local.length === 0 && (
        <p style={{ fontSize: 12, color: t.textMuted, margin: 0 }}>
          No teams defined. Team members will need to type their team name when filling sections.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {local.map((team, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Input
              value={team.name}
              onChange={v => updateTeam(i, { name: v })}
              placeholder="Team name"
              style={{ flex: 2 }}
            />
            <select
              value={team.accent}
              onChange={e => updateTeam(i, { accent: e.target.value })}
              style={{
                background: t.surface2, border: `1px solid ${t.border}`,
                borderRadius: t.r.md, padding: '8px 6px',
                fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none', flex: 1,
              }}
            >
              {ACCENTS.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <button
              onClick={() => removeTeam(i)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: t.textMuted, fontSize: 16 }}
            >×</button>
          </div>
        ))}
      </div>

      {local.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
          <ActionBtn primary onClick={() => onSave(local)}>Save teams</ActionBtn>
        </div>
      )}
    </div>
  );
}

/* ── Small reusable components ───────────────────────────────── */
function TypeBadge({ type }) {
  return (
    <span style={{
      marginLeft: 8, fontSize: 10, fontWeight: 600,
      padding: '2px 6px', borderRadius: t.r.sm,
      background: type === 'dynamic' ? t.accentDim : t.surface2,
      color: type === 'dynamic' ? t.accent : t.textMuted,
      textTransform: 'uppercase', letterSpacing: '0.06em',
    }}>
      {type}
    </span>
  );
}

function TypeToggleBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '6px 12px', borderRadius: t.r.md, fontSize: 12, fontWeight: 500,
        background: active ? t.accentDim : t.surface2,
        border: `1px solid ${active ? t.accent : t.border}`,
        color: active ? t.accent : t.textSub,
        cursor: 'pointer', fontFamily: t.font,
      }}
    >
      {children}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <span style={{ fontSize: 11, fontWeight: 500, color: t.textSub, display: 'block', marginBottom: 6 }}>
        {label}
      </span>
      {children}
    </div>
  );
}

function Input({ value, onChange, placeholder, style: extraStyle }) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        background: t.surface2, border: `1px solid ${t.border}`,
        borderRadius: t.r.md, padding: '8px 10px',
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
        width: '100%', boxSizing: 'border-box', ...extraStyle,
      }}
    />
  );
}

function ActionBtn({ onClick, primary, children }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '6px 12px', borderRadius: t.r.md,
        background: primary
          ? (hov ? t.accentHover : t.accent)
          : (hov ? t.surface2 : t.surface1),
        color: primary ? '#000' : t.textSub,
        border: primary ? 'none' : `1px solid ${hov ? t.borderHover : t.border}`,
        fontSize: 12, fontWeight: 500, fontFamily: t.font, cursor: 'pointer',
        transition: t.trans, whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms',
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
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
