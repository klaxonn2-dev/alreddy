// src/components/SkillsManagerPanel.jsx
import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

const FILE_TYPES = {
  md:   { label: 'MD',   color: '#a78bfa', bg: 'rgba(167,139,250,0.15)' },
  json: { label: 'JSON', color: '#fbbf24', bg: 'rgba(251,191,36,0.15)'  },
  yaml: { label: 'YAML', color: '#34d399', bg: 'rgba(52,211,153,0.15)'  },
  txt:  { label: 'TXT',  color: '#9ca3af', bg: 'rgba(156,163,175,0.15)' },
};

export default function SkillsManagerPanel({ onClose }) {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.email === import.meta.env.VITE_ADMIN_EMAIL;

  const [org, setOrg]                   = useState(null);
  const [projects, setProjects]         = useState([]);
  const [skills, setSkills]             = useState([]);
  const [serviceSkills, setServiceSkills] = useState([]);
  const [loading, setLoading]           = useState(true);
  const fileInputRef = useRef(null);

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => { loadAll(); }, [orgSlug]);

  async function loadAll() {
    setLoading(true);

    // Service skills (admin only — RLS blocks everyone else)
    if (isAdmin) {
      const { data } = await supabase
        .from('skills').select('*')
        .eq('level', 'service').is('owner_id', null)
        .order('order_index').order('created_at');
      setServiceSkills(data || []);
    }

    if (!orgSlug) { setLoading(false); return; }

    const { data: orgData } = await supabase
      .from('organizations').select('id, name').eq('slug', orgSlug).single();
    if (!orgData) { setLoading(false); return; }
    setOrg(orgData);

    const { data: projData } = await supabase
      .from('projects').select('id, name, slug')
      .eq('org_id', orgData.id).order('created_at');
    const projList = projData || [];
    setProjects(projList);

    // Org-level skills
    const { data: orgSkills } = await supabase
      .from('skills').select('*')
      .eq('level', 'org').eq('owner_id', orgData.id)
      .order('order_index').order('created_at');

    // Project-level skills (all projects)
    let projSkills = [];
    if (projList.length) {
      const { data: ps } = await supabase
        .from('skills').select('*')
        .eq('level', 'project')
        .in('owner_id', projList.map(p => p.id))
        .order('order_index').order('created_at');
      projSkills = ps || [];
    }

    setSkills([...(orgSkills || []), ...projSkills]);
    setLoading(false);
  }

  async function handleFiles(fileList) {
    if (!org) return;
    const files = Array.from(fileList);
    const newSkills = [];
    for (const file of files) {
      const parts = file.name.split('.');
      const rawExt = parts.length > 1 ? parts.pop().toLowerCase() : 'txt';
      const name = parts.join('.');
      const ft = ['md', 'json', 'yaml', 'yml', 'txt'].includes(rawExt)
        ? (rawExt === 'yml' ? 'yaml' : rawExt) : 'txt';
      const content = await file.text();
      const { data, error } = await supabase
        .from('skills')
        .insert({
          name, prompt: content, file_type: ft,
          level: 'org', owner_id: org.id,
          enabled: true,
          order_index: skills.length + newSkills.length,
        })
        .select().single();
      if (!error && data) newSkills.push(data);
    }
    if (newSkills.length) setSkills(prev => [...prev, ...newSkills]);
  }

  function setSkillField(id, patch, svc = false) {
    const setter = svc ? setServiceSkills : setSkills;
    setter(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  }

  async function handleToggle(id, cur, svc) {
    await supabase.from('skills').update({ enabled: !cur }).eq('id', id);
    setSkillField(id, { enabled: !cur }, svc);
  }

  async function handleDelete(id, svc) {
    await supabase.from('skills').delete().eq('id', id);
    const setter = svc ? setServiceSkills : setSkills;
    setter(prev => prev.filter(s => s.id !== id));
  }

  async function handleUpdate(id, name, prompt, fileType, svc) {
    await supabase.from('skills').update({ name, prompt, file_type: fileType }).eq('id', id);
    setSkillField(id, { name, prompt, file_type: fileType }, svc);
  }

  async function handleScopeChange(id, level, ownerId) {
    await supabase.from('skills').update({ level, owner_id: ownerId }).eq('id', id);
    setSkills(prev => prev.map(s => s.id === id ? { ...s, level, owner_id: ownerId } : s));
  }

  // Scope options for the per-skill dropdown
  const scopeOptions = org ? [
    { value: `org-${org.id}`, label: org.name, level: 'org', ownerId: org.id, group: 'Org' },
    ...projects.map(p => ({
      value: `project-${p.id}`, label: p.name,
      level: 'project', ownerId: p.id, group: 'Project',
    })),
  ] : [];

  function onDragOver(e) {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  }
  function onDrop(e) {
    e.preventDefault();
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.35)' }} />
      <div
        onDragOver={onDragOver}
        onDrop={onDrop}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0, width: 400, zIndex: 401,
          background: t.bg, borderLeft: `1px solid ${t.border}`,
          display: 'flex', flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 16px', borderBottom: `1px solid ${t.border}`, flexShrink: 0,
        }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: t.text, fontFamily: t.font }}>Skills</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                padding: '5px 11px', borderRadius: t.r.md,
                border: `1px solid ${t.border}`, background: t.surface2,
                cursor: 'pointer', fontSize: 12, fontWeight: 500,
                color: t.textSub, fontFamily: t.font,
              }}
            >
              <UploadIcon /> Upload
            </button>
            <input
              ref={fileInputRef} type="file" multiple
              accept=".md,.json,.yaml,.yml,.txt"
              style={{ display: 'none' }}
              onChange={e => { handleFiles(e.target.files); e.target.value = ''; }}
            />
            <button
              onClick={onClose}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: t.textMuted, display: 'flex', padding: 4 }}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 12px' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 40 }}>
              <Spinner />
            </div>
          ) : (
            <>
              {/* Service skills (admin only) */}
              {isAdmin && (
                <section style={{ marginBottom: 20 }}>
                  <Label>Service</Label>
                  {serviceSkills.length === 0
                    ? <Hint>No service skills yet.</Hint>
                    : serviceSkills.map(s => (
                      <SkillRow
                        key={s.id} skill={s}
                        scopeOptions={null}
                        onToggle={() => handleToggle(s.id, s.enabled, true)}
                        onDelete={() => handleDelete(s.id, true)}
                        onUpdate={(n, p, ft) => handleUpdate(s.id, n, p, ft, true)}
                      />
                    ))
                  }
                </section>
              )}

              {/* Org + project skills */}
              {!orgSlug
                ? <Hint>Open an org to manage skills.</Hint>
                : skills.length === 0
                  ? <Hint>Drop or upload .md / .json / .yaml files to add skills.</Hint>
                  : skills.map(s => (
                    <SkillRow
                      key={s.id} skill={s}
                      scopeOptions={scopeOptions}
                      currentScopeValue={`${s.level}-${s.owner_id}`}
                      onScopeChange={(level, ownerId) => handleScopeChange(s.id, level, ownerId)}
                      onToggle={() => handleToggle(s.id, s.enabled, false)}
                      onDelete={() => handleDelete(s.id, false)}
                      onUpdate={(n, p, ft) => handleUpdate(s.id, n, p, ft, false)}
                    />
                  ))
              }
            </>
          )}
        </div>

        {/* Footer hint */}
        <div style={{
          padding: '8px 16px 12px', borderTop: `1px solid ${t.border}`, flexShrink: 0,
          fontSize: 11, color: t.textMuted, textAlign: 'center', fontFamily: t.font,
        }}>
          Drop .md · .json · .yaml · .txt anywhere to add
        </div>
      </div>
    </>
  );
}

// ─── Skill row ────────────────────────────────────────────────────────────────

function SkillRow({ skill, scopeOptions, currentScopeValue, onScopeChange, onToggle, onDelete, onUpdate }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing]   = useState(false);
  const [form, setForm]         = useState({ name: skill.name, prompt: skill.prompt, ft: skill.file_type || 'md' });
  const [saving, setSaving]     = useState(false);
  const [hov, setHov]           = useState(false);
  const ft = FILE_TYPES[skill.file_type || 'md'] || FILE_TYPES.md;

  // Keep form in sync when skill changes from outside
  useEffect(() => {
    if (!editing) setForm({ name: skill.name, prompt: skill.prompt, ft: skill.file_type || 'md' });
  }, [skill.name, skill.prompt, skill.file_type]);

  async function save() {
    if (!form.name.trim()) return;
    setSaving(true);
    await onUpdate(form.name.trim(), form.prompt, form.ft);
    setSaving(false);
    setEditing(false);
  }

  function cancelEdit() {
    setEditing(false);
    setForm({ name: skill.name, prompt: skill.prompt, ft: skill.file_type || 'md' });
  }

  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        borderRadius: t.r.lg, marginBottom: 3,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        background: expanded || hov ? t.surface1 : 'transparent',
        opacity: skill.enabled ? 1 : 0.4,
        transition: 'background 150ms, border-color 150ms, opacity 150ms',
        overflow: 'hidden',
      }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px' }}>
        {/* Type badge */}
        <span style={{
          padding: '2px 5px', borderRadius: t.r.sm,
          background: ft.bg, color: ft.color,
          fontSize: 9, fontWeight: 700, letterSpacing: '0.05em',
          fontFamily: 'monospace', flexShrink: 0, userSelect: 'none',
        }}>
          {ft.label}
        </span>

        {/* Name */}
        <span
          onClick={() => setExpanded(e => !e)}
          style={{
            flex: 1, fontSize: 12, fontWeight: 500, color: t.text,
            cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
        >
          {skill.name}
        </span>

        {/* Scope selector */}
        {scopeOptions && scopeOptions.length > 0 && (
          <select
            value={currentScopeValue || ''}
            onChange={e => {
              const opt = scopeOptions.find(o => o.value === e.target.value);
              if (opt) onScopeChange(opt.level, opt.ownerId);
            }}
            onClick={e => e.stopPropagation()}
            style={{
              padding: '3px 5px', borderRadius: t.r.sm,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 11, color: t.textMuted, fontFamily: t.font,
              outline: 'none', cursor: 'pointer', flexShrink: 0, maxWidth: 100,
            }}
          >
            <optgroup label="Org">
              {scopeOptions.filter(o => o.group === 'Org').map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </optgroup>
            {scopeOptions.some(o => o.group === 'Project') && (
              <optgroup label="Projects">
                {scopeOptions.filter(o => o.group === 'Project').map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </optgroup>
            )}
          </select>
        )}

        {/* Toggle */}
        <button
          onClick={e => { e.stopPropagation(); onToggle(); }}
          style={{
            width: 28, height: 16, borderRadius: 8, border: 'none', padding: 0,
            background: skill.enabled ? t.accent : t.surface3,
            cursor: 'pointer', position: 'relative', flexShrink: 0, transition: 'background 150ms',
          }}
        >
          <span style={{
            position: 'absolute', width: 12, height: 12, borderRadius: '50%', background: '#fff',
            top: 2, left: skill.enabled ? 14 : 2,
            transition: 'left 150ms cubic-bezier(0.23,1,0.32,1)',
          }} />
        </button>

        {/* More menu */}
        <RowMenu
          visible={hov}
          onEdit={() => { setExpanded(true); setEditing(true); }}
          onDelete={onDelete}
        />
      </div>

      {/* Expanded: read-only preview */}
      {expanded && !editing && (
        <div
          onClick={() => setEditing(true)}
          style={{
            borderTop: `1px solid ${t.border}`, padding: '8px 10px',
            fontFamily: 'monospace', fontSize: 11, color: t.textSub,
            lineHeight: 1.65, maxHeight: 160, overflowY: 'auto',
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            background: t.surface2, cursor: 'text',
          }}
        >
          {skill.prompt || (
            <span style={{ color: t.textMuted, fontStyle: 'italic' }}>Empty — click to edit</span>
          )}
        </div>
      )}

      {/* Editing */}
      {editing && (
        <div style={{ borderTop: `1px solid ${t.border}`, padding: '10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              style={{
                flex: 1, padding: '5px 8px', borderRadius: t.r.sm,
                background: t.surface2, border: `1px solid ${t.border}`,
                fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
              }}
            />
            <select
              value={form.ft}
              onChange={e => setForm(f => ({ ...f, ft: e.target.value }))}
              style={{
                padding: '5px 6px', borderRadius: t.r.sm,
                background: t.surface2, border: `1px solid ${t.border}`,
                fontSize: 11, color: t.textSub, fontFamily: t.font, outline: 'none', cursor: 'pointer',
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
              padding: '7px 8px', borderRadius: t.r.sm,
              background: t.surface2, border: `1px solid ${t.border}`,
              fontSize: 11, color: t.text, fontFamily: 'monospace',
              outline: 'none', resize: 'vertical', lineHeight: 1.6,
            }}
          />
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button onClick={cancelEdit} style={{
              padding: '4px 10px', borderRadius: t.r.sm,
              border: `1px solid ${t.border}`, background: 'none',
              cursor: 'pointer', fontSize: 11, color: t.textSub, fontFamily: t.font,
            }}>Cancel</button>
            <button onClick={save} disabled={saving} style={{
              padding: '4px 10px', borderRadius: t.r.sm, border: 'none',
              background: t.accent, cursor: 'pointer',
              fontSize: 11, fontWeight: 600, color: '#fff', fontFamily: t.font,
            }}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Row context menu ─────────────────────────────────────────────────────────

function RowMenu({ visible, onEdit, onDelete }) {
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
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: visible || open ? t.textMuted : 'transparent',
          padding: '0 2px', fontSize: 14, lineHeight: 1, transition: 'color 150ms',
        }}
      >···</button>
      {open && (
        <div style={{
          position: 'absolute', right: 0, top: '100%', zIndex: 500,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.lg, padding: 4, minWidth: 100,
          boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
        }}>
          <MenuItem onClick={() => { onEdit(); setOpen(false); }}>Edit</MenuItem>
          <MenuItem onClick={() => { onDelete(); setOpen(false); }} danger>Delete</MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ onClick, danger, children }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'block', width: '100%', padding: '6px 10px',
        background: hov ? t.surface2 : 'none', border: 'none', borderRadius: t.r.md,
        cursor: 'pointer', fontSize: 12,
        color: danger ? '#f56565' : t.textSub,
        fontFamily: t.font, textAlign: 'left',
      }}
    >{children}</button>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Label({ children }) {
  return (
    <p style={{
      fontSize: 10, fontWeight: 700, color: t.textMuted,
      textTransform: 'uppercase', letterSpacing: '0.09em',
      margin: '0 0 6px 2px', fontFamily: t.font,
    }}>{children}</p>
  );
}

function Hint({ children }) {
  return <p style={{ fontSize: 12, color: t.textMuted, margin: 0, fontFamily: t.font }}>{children}</p>;
}

function Spinner() {
  return (
    <>
      <style>{`@keyframes _spin { to { transform: rotate(360deg) } }`}</style>
      <div style={{ width: 16, height: 16, borderRadius: '50%', border: `1.5px solid ${t.border}`, borderTopColor: t.accent, animation: '_spin 0.7s linear infinite' }} />
    </>
  );
}

function UploadIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M6 7.5V1.5M6 1.5L3.5 4M6 1.5L8.5 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M1 9V10.5C1 11.05 1.45 11.5 2 11.5H10C10.55 11.5 11 11.05 11 10.5V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}
