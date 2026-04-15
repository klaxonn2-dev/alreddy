// src/components/SkillsManager.jsx
import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

// levels: [{ level, ownerId, label, editable }] — ordered general→specific
// defaultLevel: level string for initially active tab (defaults to last)
export default function SkillsManager({ levels, defaultLevel }) {
  const defaultIdx = defaultLevel
    ? Math.max(levels.findIndex(l => l.level === defaultLevel), 0)
    : levels.length - 1;
  const [activeIdx, setActiveIdx] = useState(defaultIdx);
  const [skillsByKey, setSkillsByKey] = useState({});

  const cacheKey = (l) => `${l.level}-${l.ownerId ?? 'null'}`;

  useEffect(() => { levels.forEach(loadLevel); }, []);

  async function loadLevel(lvl) {
    const key = cacheKey(lvl);
    let q = supabase.from('skills').select('*').eq('level', lvl.level);
    q = lvl.ownerId === null ? q.is('owner_id', null) : q.eq('owner_id', lvl.ownerId);
    const { data } = await q.order('created_at', { ascending: true });
    setSkillsByKey(prev => ({ ...prev, [key]: data || [] }));
  }

  const activeLevel = levels[activeIdx];
  const activeKey   = cacheKey(activeLevel);
  const parentLevels = levels.slice(0, activeIdx);

  async function handleToggle(skill, lvl) {
    const key = cacheKey(lvl);
    await supabase.from('skills').update({ enabled: !skill.enabled }).eq('id', skill.id);
    setSkillsByKey(prev => ({
      ...prev,
      [key]: prev[key].map(s => s.id === skill.id ? { ...s, enabled: !s.enabled } : s),
    }));
  }

  async function handleAdd(name, prompt) {
    const { data, error } = await supabase
      .from('skills')
      .insert({ name, prompt, level: activeLevel.level, owner_id: activeLevel.ownerId ?? null, enabled: true })
      .select().single();
    if (!error && data) {
      setSkillsByKey(prev => ({ ...prev, [activeKey]: [...(prev[activeKey] || []), data] }));
    }
    return { error };
  }

  async function handleUpdate(id, name, prompt) {
    const { error } = await supabase.from('skills').update({ name, prompt }).eq('id', id);
    if (!error) {
      setSkillsByKey(prev => ({
        ...prev,
        [activeKey]: prev[activeKey].map(s => s.id === id ? { ...s, name, prompt } : s),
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

  const activeSkills    = skillsByKey[activeKey] || [];
  const inheritedSkills = parentLevels.flatMap(l => skillsByKey[cacheKey(l)] || []);

  return (
    <div style={{ fontFamily: t.font }}>
      {levels.length > 1 && (
        <div style={{ display: 'flex', borderBottom: `1px solid ${t.border}`, marginBottom: 24 }}>
          {levels.map((l, i) => (
            <button
              key={l.level}
              onClick={() => setActiveIdx(i)}
              style={{
                padding: '8px 16px', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: t.font, fontSize: 13,
                fontWeight: activeIdx === i ? 600 : 400,
                color: activeIdx === i ? t.text : t.textMuted,
                borderBottom: activeIdx === i ? `2px solid ${t.accent}` : '2px solid transparent',
                marginBottom: -1, transition: 'color 150ms, border-color 150ms',
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}

      <SkillList
        skills={activeSkills}
        editable={activeLevel.editable}
        onToggle={(s) => handleToggle(s, activeLevel)}
        onAdd={handleAdd}
        onUpdate={handleUpdate}
        onDelete={handleDelete}
      />

      {activeLevel.editable && inheritedSkills.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.08em',
            paddingTop: 16, borderTop: `1px solid ${t.border}`, margin: '0 0 10px',
          }}>
            Inherited
          </p>
          {inheritedSkills.map(s => (
            <SkillRow key={s.id} skill={s} editable={false} inherited />
          ))}
        </div>
      )}
    </div>
  );
}

function SkillList({ skills, editable, onToggle, onAdd, onUpdate, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm]     = useState({ name: '', prompt: '' });
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => { if (adding) nameRef.current?.focus(); }, [adding]);

  async function handleAdd() {
    if (!form.name.trim() || !form.prompt.trim()) return;
    setSaving(true);
    const { error } = await onAdd(form.name.trim(), form.prompt.trim());
    setSaving(false);
    if (!error) { setForm({ name: '', prompt: '' }); setAdding(false); }
  }

  if (!editable && skills.length === 0) {
    return <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>No skills at this level.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {skills.map(s => (
        <SkillRow
          key={s.id}
          skill={s}
          editable={editable}
          onToggle={() => onToggle(s)}
          onUpdate={onUpdate}
          onDelete={() => onDelete(s.id)}
        />
      ))}

      {editable && !adding && (
        <button
          onClick={() => setAdding(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 14px',
            border: `1px dashed ${t.border}`, borderRadius: t.r.xl,
            background: 'none', cursor: 'pointer',
            fontSize: 13, color: t.textMuted, fontFamily: t.font,
          }}
        >
          <span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Add skill
        </button>
      )}

      {editable && adding && (
        <div style={{
          padding: '14px 16px',
          border: `1px solid ${t.accent}`, borderRadius: t.r.xl,
          background: t.surface1, display: 'flex', flexDirection: 'column', gap: 10,
        }}>
          <input
            ref={nameRef}
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            placeholder="Skill name"
            style={{
              padding: '8px 12px', borderRadius: t.r.lg,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
            }}
          />
          <textarea
            value={form.prompt}
            onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))}
            placeholder="Instruction for Claude…"
            rows={3}
            style={{
              padding: '8px 12px', borderRadius: t.r.lg,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 13, color: t.text, fontFamily: t.font,
              outline: 'none', resize: 'vertical',
            }}
          />
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button
              onClick={() => { setAdding(false); setForm({ name: '', prompt: '' }); }}
              style={{
                padding: '6px 14px', borderRadius: t.r.lg,
                border: `1px solid ${t.border}`, background: 'none',
                cursor: 'pointer', fontSize: 13, color: t.textSub, fontFamily: t.font,
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleAdd}
              disabled={saving || !form.name.trim() || !form.prompt.trim()}
              style={{
                padding: '6px 14px', borderRadius: t.r.lg, border: 'none',
                background: t.accent, cursor: saving ? 'not-allowed' : 'pointer',
                fontSize: 13, fontWeight: 600, color: '#fff', fontFamily: t.font,
                opacity: (!form.name.trim() || !form.prompt.trim()) ? 0.5 : 1,
              }}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SkillRow({ skill, editable, inherited, onToggle, onUpdate, onDelete }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing]   = useState(false);
  const [form, setForm]         = useState({ name: skill.name, prompt: skill.prompt });
  const [saving, setSaving]     = useState(false);
  const [hov, setHov]           = useState(false);

  async function handleSave() {
    if (!form.name.trim() || !form.prompt.trim()) return;
    setSaving(true);
    const { error } = await onUpdate(skill.id, form.name.trim(), form.prompt.trim());
    setSaving(false);
    if (!error) setEditing(false);
  }

  if (editing) {
    return (
      <div style={{
        padding: '14px 16px', border: `1px solid ${t.accent}`,
        borderRadius: t.r.xl, background: t.surface1,
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        <input
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
          style={{
            padding: '8px 12px', borderRadius: t.r.lg,
            background: t.surface2, border: `1px solid ${t.border}`,
            fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
          }}
        />
        <textarea
          value={form.prompt}
          onChange={e => setForm(f => ({ ...f, prompt: e.target.value }))}
          rows={3}
          style={{
            padding: '8px 12px', borderRadius: t.r.lg,
            background: t.surface2, border: `1px solid ${t.border}`,
            fontSize: 13, color: t.text, fontFamily: t.font,
            outline: 'none', resize: 'vertical',
          }}
        />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={() => { setEditing(false); setForm({ name: skill.name, prompt: skill.prompt }); }}
            style={{
              padding: '6px 14px', borderRadius: t.r.lg,
              border: `1px solid ${t.border}`, background: 'none',
              cursor: 'pointer', fontSize: 13, color: t.textSub, fontFamily: t.font,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '6px 14px', borderRadius: t.r.lg, border: 'none',
              background: t.accent, cursor: 'pointer',
              fontSize: 13, fontWeight: 600, color: '#fff', fontFamily: t.font,
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setMenuOpen(false); }}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 14px',
        background: hov && !inherited ? t.surface2 : (skill.enabled ? t.surface1 : 'transparent'),
        border: `1px solid ${skill.enabled ? t.border : 'transparent'}`,
        borderRadius: t.r.xl,
        opacity: inherited ? 0.5 : 1,
        transition: 'background 150ms, border-color 150ms',
        position: 'relative',
      }}
    >
      <span style={{
        flex: 1, fontSize: 13, fontWeight: 500,
        color: skill.enabled ? t.text : t.textMuted,
      }}>
        {skill.name}
      </span>

      {/* Toggle */}
      <button
        onClick={editable && !inherited ? onToggle : undefined}
        disabled={inherited}
        style={{
          width: 32, height: 18, borderRadius: 9, border: 'none', padding: 0,
          background: skill.enabled ? t.accent : t.surface3,
          cursor: inherited ? 'default' : 'pointer',
          position: 'relative', flexShrink: 0, transition: 'background 150ms',
        }}
      >
        <span style={{
          position: 'absolute',
          width: 14, height: 14, borderRadius: '50%', background: '#fff',
          top: 2, left: skill.enabled ? 16 : 2,
          transition: 'left 150ms cubic-bezier(0.23,1,0.32,1)',
        }} />
      </button>

      {/* Context menu (editable only) */}
      {editable && !inherited && (
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setMenuOpen(o => !o)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: hov ? t.textSub : 'transparent',
              fontSize: 16, padding: '0 2px',
              fontFamily: t.font, transition: 'color 150ms',
              lineHeight: 1,
            }}
          >
            ···
          </button>
          {menuOpen && (
            <div style={{
              position: 'absolute', right: 0, top: '100%', zIndex: 100,
              background: t.surface1, border: `1px solid ${t.border}`,
              borderRadius: t.r.xl, padding: 4, minWidth: 120,
              boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
            }}>
              <button
                onClick={() => { setEditing(true); setMenuOpen(false); }}
                style={{
                  display: 'block', width: '100%', padding: '7px 12px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 13, color: t.textSub, fontFamily: t.font, textAlign: 'left',
                }}
              >
                Edit
              </button>
              <button
                onClick={() => { onDelete(); setMenuOpen(false); }}
                style={{
                  display: 'block', width: '100%', padding: '7px 12px',
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 13, color: '#f56565', fontFamily: t.font, textAlign: 'left',
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
