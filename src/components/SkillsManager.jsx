// src/components/SkillsManager.jsx
import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

const FILE_TYPES = {
  md:   { label: 'MD',   color: '#a78bfa', bg: 'rgba(167,139,250,0.15)' },
  json: { label: 'JSON', color: '#fbbf24', bg: 'rgba(251,191,36,0.15)'  },
  yaml: { label: 'YAML', color: '#34d399', bg: 'rgba(52,211,153,0.15)'  },
  txt:  { label: 'TXT',  color: '#9ca3af', bg: 'rgba(156,163,175,0.15)' },
};

// levels: [{ level, ownerId, label, editable }]
// defaultLevel: level string for active tab
export default function SkillsManager({ levels, defaultLevel }) {
  const defaultIdx = defaultLevel
    ? Math.max(levels.findIndex(l => l.level === defaultLevel), 0)
    : levels.length - 1;
  const [activeIdx, setActiveIdx]       = useState(defaultIdx);
  const [skillsByKey, setSkillsByKey]   = useState({});
  const [isDragOver, setIsDragOver]     = useState(false);
  const [draggedId, setDraggedId]       = useState(null);
  const [dragOverId, setDragOverId]     = useState(null);

  const cacheKey = (l) => `${l.level}-${l.ownerId ?? 'null'}`;

  useEffect(() => { levels.forEach(loadLevel); }, []);

  async function loadLevel(lvl) {
    const key = cacheKey(lvl);
    let q = supabase.from('skills').select('*').eq('level', lvl.level);
    q = lvl.ownerId === null ? q.is('owner_id', null) : q.eq('owner_id', lvl.ownerId);
    const { data } = await q.order('order_index', { ascending: true }).order('created_at', { ascending: true });
    setSkillsByKey(prev => ({ ...prev, [key]: data || [] }));
  }

  const activeLevel  = levels[activeIdx];
  const activeKey    = cacheKey(activeLevel);
  const parentLevels = levels.slice(0, activeIdx);

  async function handleToggle(skill) {
    await supabase.from('skills').update({ enabled: !skill.enabled }).eq('id', skill.id);
    setSkillsByKey(prev => ({
      ...prev,
      [activeKey]: prev[activeKey].map(s => s.id === skill.id ? { ...s, enabled: !s.enabled } : s),
    }));
  }

  async function handleAdd(name, prompt, fileType = 'md') {
    const list = skillsByKey[activeKey] || [];
    const { data, error } = await supabase
      .from('skills')
      .insert({
        name, prompt, file_type: fileType,
        level: activeLevel.level,
        owner_id: activeLevel.ownerId ?? null,
        enabled: true,
        order_index: list.length,
      })
      .select().single();
    if (!error && data) {
      setSkillsByKey(prev => ({ ...prev, [activeKey]: [...(prev[activeKey] || []), data] }));
    }
    return { error };
  }

  async function handleUpdate(id, name, prompt, fileType) {
    const { error } = await supabase.from('skills').update({ name, prompt, file_type: fileType }).eq('id', id);
    if (!error) {
      setSkillsByKey(prev => ({
        ...prev,
        [activeKey]: prev[activeKey].map(s => s.id === id ? { ...s, name, prompt, file_type: fileType } : s),
      }));
    }
    return { error };
  }

  async function handleDelete(id) {
    await supabase.from('skills').delete().eq('id', id);
    setSkillsByKey(prev => ({
      ...prev,
      [activeKey]: prev[activeKey].filter(s => s.id !== id),
    }));
  }

  async function handleReorder(newList) {
    const updated = newList.map((s, i) => ({ ...s, order_index: i }));
    setSkillsByKey(prev => ({ ...prev, [activeKey]: updated }));
    await Promise.all(
      updated.map(s => supabase.from('skills').update({ order_index: s.order_index }).eq('id', s.id))
    );
  }

  // Drop files from OS/Finder
  async function handleFileDrop(e) {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (!files.length) return;
    for (const file of files) {
      const parts = file.name.split('.');
      const rawExt = parts.length > 1 ? parts.pop().toLowerCase() : 'txt';
      const name   = parts.join('.');
      const ft     = ['md', 'json', 'yaml', 'yml', 'txt'].includes(rawExt)
        ? (rawExt === 'yml' ? 'yaml' : rawExt)
        : 'txt';
      const content = await file.text();
      await handleAdd(name, content, ft);
    }
  }

  function onContainerDragOver(e) {
    if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setIsDragOver(true); }
  }

  const activeSkills    = skillsByKey[activeKey] || [];
  const inheritedSkills = parentLevels.flatMap(l => skillsByKey[cacheKey(l)] || []);

  return (
    <div style={{ fontFamily: t.font }}>

      {/* Segmented control */}
      {levels.length > 1 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{
            display: 'inline-flex', gap: 2,
            background: t.surface2, borderRadius: t.r.xl, padding: 3,
          }}>
            {levels.map((l, i) => (
              <button
                key={l.level}
                onClick={() => setActiveIdx(i)}
                style={{
                  padding: '5px 16px', borderRadius: t.r.lg, border: 'none',
                  background: activeIdx === i ? t.surface1 : 'transparent',
                  boxShadow: activeIdx === i ? '0 1px 4px rgba(0,0,0,0.18)' : 'none',
                  cursor: 'pointer', fontFamily: t.font,
                  fontSize: 12, fontWeight: activeIdx === i ? 600 : 400,
                  color: activeIdx === i ? t.text : t.textMuted,
                  transition: 'background 150ms, box-shadow 150ms, color 150ms',
                  whiteSpace: 'nowrap',
                }}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* File list + drop zone */}
      <div
        onDragOver={activeLevel.editable ? onContainerDragOver : undefined}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={activeLevel.editable ? handleFileDrop : undefined}
        style={{
          borderRadius: t.r.xl,
          border: `2px ${isDragOver ? 'dashed' : 'solid'} ${isDragOver ? t.accent : 'transparent'}`,
          background: isDragOver ? t.accentAlpha10 : 'transparent',
          padding: 2,
          transition: 'border-color 150ms, background 150ms',
        }}
      >
        {!activeLevel.editable && activeSkills.length === 0 && (
          <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>No skills at this level.</p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {activeSkills.map((skill, index) => (
            <SkillFileCard
              key={skill.id}
              skill={skill}
              editable={activeLevel.editable}
              isDraggedOver={dragOverId === skill.id && draggedId !== skill.id}
              onToggle={() => handleToggle(skill)}
              onUpdate={(name, prompt, ft) => handleUpdate(skill.id, name, prompt, ft)}
              onDelete={() => handleDelete(skill.id)}
              onDragStart={() => setDraggedId(skill.id)}
              onDragEnd={() => { setDraggedId(null); setDragOverId(null); }}
              onDragOver={(e) => {
                if (!draggedId) return;
                e.preventDefault();
                if (draggedId !== skill.id) setDragOverId(skill.id);
              }}
              onDrop={(e) => {
                e.stopPropagation();
                if (!draggedId || draggedId === skill.id) return;
                const list = [...activeSkills];
                const from = list.findIndex(s => s.id === draggedId);
                const [moved] = list.splice(from, 1);
                list.splice(index, 0, moved);
                handleReorder(list);
                setDragOverId(null);
              }}
            />
          ))}
        </div>

        {activeLevel.editable && (
          <AddSkillForm onAdd={handleAdd} isDragOver={isDragOver && activeSkills.length === 0} />
        )}
      </div>

      {/* Inherited */}
      {activeLevel.editable && inheritedSkills.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.08em',
            paddingTop: 16, borderTop: `1px solid ${t.border}`, margin: '0 0 8px',
          }}>
            Inherited
          </p>
          {inheritedSkills.map(s => (
            <SkillFileCard key={s.id} skill={s} editable={false} inherited />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── File card ────────────────────────────────────────────────────────────────

function SkillFileCard({
  skill, editable, inherited,
  isDraggedOver,
  onToggle, onUpdate, onDelete,
  onDragStart, onDragEnd, onDragOver, onDrop,
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing]   = useState(false);
  const [form, setForm]         = useState({ name: skill.name, prompt: skill.prompt, ft: skill.file_type || 'md' });
  const [saving, setSaving]     = useState(false);
  const [hov, setHov]           = useState(false);
  const ft = FILE_TYPES[form.ft] || FILE_TYPES.md;

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    await onUpdate(form.name.trim(), form.prompt, form.ft);
    setSaving(false);
    setEditing(false);
  }

  function openEdit() { setExpanded(true); setEditing(true); }
  function cancelEdit() {
    setEditing(false);
    setForm({ name: skill.name, prompt: skill.prompt, ft: skill.file_type || 'md' });
    if (!skill.prompt) setExpanded(false);
  }

  return (
    <div
      draggable={editable && !inherited}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        borderRadius: t.r.lg,
        border: `1px solid ${isDraggedOver ? t.accent : hov && !inherited ? t.borderHover : t.border}`,
        background: expanded || (hov && !inherited) ? t.surface1 : 'transparent',
        opacity: inherited ? 0.55 : skill.enabled ? 1 : 0.4,
        transition: 'border-color 150ms, background 150ms, opacity 150ms',
        overflow: 'hidden',
        marginTop: isDraggedOver ? 4 : 0,
      }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px' }}>

        {/* Drag handle */}
        {editable && !inherited && (
          <span style={{
            cursor: 'grab', flexShrink: 0, display: 'flex', alignItems: 'center',
            color: hov ? t.textMuted : 'transparent', transition: 'color 150ms',
          }}>
            <DragDots />
          </span>
        )}

        {/* File type badge */}
        <span style={{
          padding: '2px 5px', borderRadius: t.r.sm,
          background: ft.bg, color: ft.color,
          fontSize: 9, fontWeight: 700, letterSpacing: '0.05em',
          fontFamily: 'monospace', flexShrink: 0, userSelect: 'none',
        }}>
          {ft.label}
        </span>

        {/* Name — click to expand */}
        <span
          onClick={() => !inherited && setExpanded(e => !e)}
          style={{
            flex: 1, fontSize: 13, fontWeight: 500,
            color: skill.enabled ? t.text : t.textMuted,
            cursor: 'pointer',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
        >
          {skill.name}
        </span>

        {/* Toggle */}
        {!inherited && (
          <button
            onClick={editable ? onToggle : undefined}
            style={{
              width: 28, height: 16, borderRadius: 8, border: 'none', padding: 0,
              background: skill.enabled ? t.accent : t.surface3,
              cursor: editable ? 'pointer' : 'default',
              position: 'relative', flexShrink: 0, transition: 'background 150ms',
            }}
          >
            <span style={{
              position: 'absolute', width: 12, height: 12, borderRadius: '50%', background: '#fff',
              top: 2, left: skill.enabled ? 14 : 2,
              transition: 'left 150ms cubic-bezier(0.23,1,0.32,1)',
            }} />
          </button>
        )}

        {/* More menu */}
        {editable && !inherited && (
          <MoreMenu visible={hov} onEdit={openEdit} onDelete={onDelete} />
        )}
      </div>

      {/* Expanded: read-only preview */}
      {expanded && !editing && (
        <div
          onClick={editable ? openEdit : undefined}
          style={{
            borderTop: `1px solid ${t.border}`,
            padding: '10px 12px',
            fontFamily: 'monospace', fontSize: 12, color: t.textSub,
            lineHeight: 1.6, maxHeight: 180, overflowY: 'auto',
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            background: t.surface2,
            cursor: editable ? 'text' : 'default',
          }}
        >
          {skill.prompt
            ? skill.prompt
            : <span style={{ color: t.textMuted, fontStyle: 'italic' }}>Empty — click to edit</span>
          }
        </div>
      )}

      {/* Editing */}
      {editing && (
        <div style={{ borderTop: `1px solid ${t.border}`, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="File name"
              style={{
                flex: 1, padding: '6px 10px', borderRadius: t.r.md,
                background: t.surface2, border: `1px solid ${t.border}`,
                fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
              }}
            />
            <select
              value={form.ft}
              onChange={e => setForm(f => ({ ...f, ft: e.target.value }))}
              style={{
                padding: '6px 8px', borderRadius: t.r.md,
                background: t.surface2, border: `1px solid ${t.border}`,
                fontSize: 12, color: t.textSub, fontFamily: t.font,
                outline: 'none', cursor: 'pointer',
              }}
            >
              <option value="md">MD</option>
              <option value="json">JSON</option>
              <option value="yaml">YAML</option>
              <option value="txt">TXT</option>
            </select>
          </div>
          <textarea
            value={form.prompt}
            onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))}
            rows={7}
            style={{
              padding: '8px 10px', borderRadius: t.r.md,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 12, color: t.text, fontFamily: 'monospace',
              outline: 'none', resize: 'vertical', lineHeight: 1.6,
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={cancelEdit} style={{
              padding: '5px 12px', borderRadius: t.r.md,
              border: `1px solid ${t.border}`, background: 'none',
              cursor: 'pointer', fontSize: 12, color: t.textSub, fontFamily: t.font,
            }}>Cancel</button>
            <button onClick={handleSave} disabled={saving} style={{
              padding: '5px 12px', borderRadius: t.r.md, border: 'none',
              background: t.accent, cursor: 'pointer',
              fontSize: 12, fontWeight: 600, color: '#fff', fontFamily: t.font,
            }}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Add skill form ───────────────────────────────────────────────────────────

function AddSkillForm({ onAdd, isDragOver }) {
  const [open, setOpen]     = useState(false);
  const [form, setForm]     = useState({ name: '', prompt: '', ft: 'md' });
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => { if (open) nameRef.current?.focus(); }, [open]);

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    const { error } = await onAdd(form.name.trim(), form.prompt, form.ft);
    setSaving(false);
    if (!error) { setForm({ name: '', prompt: '', ft: 'md' }); setOpen(false); }
  }

  if (open) {
    return (
      <div style={{
        marginTop: 3, borderRadius: t.r.lg,
        border: `1px solid ${t.accent}`, background: t.surface1,
        padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            ref={nameRef}
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            placeholder="File name"
            onKeyDown={e => e.key === 'Escape' && setOpen(false)}
            style={{
              flex: 1, padding: '6px 10px', borderRadius: t.r.md,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
            }}
          />
          <select
            value={form.ft}
            onChange={e => setForm(f => ({ ...f, ft: e.target.value }))}
            style={{
              padding: '6px 8px', borderRadius: t.r.md,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 12, color: t.textSub, fontFamily: t.font,
              outline: 'none', cursor: 'pointer',
            }}
          >
            <option value="md">MD</option>
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
            <option value="txt">TXT</option>
          </select>
        </div>
        <textarea
          value={form.prompt}
          onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))}
          placeholder="Content…"
          rows={6}
          style={{
            padding: '8px 10px', borderRadius: t.r.md,
            background: t.surface2, border: `1px solid ${t.border}`,
            fontSize: 12, color: t.text, fontFamily: 'monospace',
            outline: 'none', resize: 'vertical', lineHeight: 1.6,
          }}
        />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={() => setOpen(false)} style={{
            padding: '5px 12px', borderRadius: t.r.md,
            border: `1px solid ${t.border}`, background: 'none',
            cursor: 'pointer', fontSize: 12, color: t.textSub, fontFamily: t.font,
          }}>Cancel</button>
          <button onClick={handleSave} disabled={saving || !form.name.trim()} style={{
            padding: '5px 12px', borderRadius: t.r.md, border: 'none',
            background: t.accent, cursor: saving ? 'not-allowed' : 'pointer',
            fontSize: 12, fontWeight: 600, color: '#fff', fontFamily: t.font,
            opacity: !form.name.trim() ? 0.5 : 1,
          }}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={() => setOpen(true)}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        width: '100%', marginTop: 3,
        padding: '7px 12px', borderRadius: t.r.lg,
        border: `1px dashed ${isDragOver ? t.accent : t.border}`,
        background: 'none', cursor: 'pointer',
        fontSize: 12, color: isDragOver ? t.accent : t.textMuted, fontFamily: t.font,
        transition: 'border-color 150ms, color 150ms',
      }}
    >
      <span style={{ fontSize: 14, lineHeight: 1 }}>+</span>
      {isDragOver ? 'Drop to add' : 'New skill'}
    </button>
  );
}

// ─── More menu ────────────────────────────────────────────────────────────────

function MoreMenu({ visible, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e) { if (!ref.current?.contains(e.target)) setOpen(false); }
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer', lineHeight: 1,
          color: visible || open ? t.textMuted : 'transparent',
          padding: '0 2px', fontSize: 14, transition: 'color 150ms',
        }}
      >
        ···
      </button>
      {open && (
        <div style={{
          position: 'absolute', right: 0, top: '100%', zIndex: 100,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.lg, padding: 4, minWidth: 110,
          boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
        }}>
          <button onClick={() => { onEdit(); setOpen(false); }} style={{
            display: 'block', width: '100%', padding: '6px 10px',
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 12, color: t.textSub, fontFamily: t.font, textAlign: 'left',
          }}>Edit</button>
          <button onClick={() => { onDelete(); setOpen(false); }} style={{
            display: 'block', width: '100%', padding: '6px 10px',
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: 12, color: '#f56565', fontFamily: t.font, textAlign: 'left',
          }}>Delete</button>
        </div>
      )}
    </div>
  );
}

// ─── Drag dots icon ───────────────────────────────────────────────────────────

function DragDots() {
  return (
    <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor">
      <circle cx="2" cy="2"  r="1.4" />
      <circle cx="8" cy="2"  r="1.4" />
      <circle cx="2" cy="7"  r="1.4" />
      <circle cx="8" cy="7"  r="1.4" />
      <circle cx="2" cy="12" r="1.4" />
      <circle cx="8" cy="12" r="1.4" />
    </svg>
  );
}
