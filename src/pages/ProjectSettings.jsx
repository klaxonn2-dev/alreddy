import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import ImageUploader from '../components/ImageUploader';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

export default function ProjectSettings() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [authSettings, setAuthSettings] = useState({
    allow_google: true,
    allow_email: false,
    domain_restriction: [],
    require_email_confirmation: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [domainInput, setDomainInput] = useState('');
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const savedTimerRef = useRef(null);

  useEffect(() => {
    return () => { if (savedTimerRef.current) clearTimeout(savedTimerRef.current); };
  }, []);

  useEffect(() => {
    if (!orgSlug || !projectSlug || !user) return;
    async function load() {
      setLoading(true);
      const { data: proj } = await supabase
        .from('projects')
        .select('id, slug, name, org_id, avatar_url, organizations!inner(slug)')
        .eq('organizations.slug', orgSlug)
        .eq('slug', projectSlug)
        .single();
      if (!proj) { setLoading(false); return; }
      setProject(proj);
      setNewName(proj.name);

      const { data: authData } = await supabase
        .from('project_auth_settings')
        .select('*')
        .eq('project_id', proj.id)
        .maybeSingle();
      if (authData) {
        setAuthSettings({
          allow_google: authData.allow_google,
          allow_email: authData.allow_email,
          domain_restriction: authData.domain_restriction || [],
          require_email_confirmation: authData.require_email_confirmation,
        });
      }
      setLoading(false);
    }
    load();
  }, [orgSlug, projectSlug, user]);

  const handleSaveAuth = async () => {
    if (!project) return;
    setSaving(true);
    setError('');
    const { error: err } = await supabase
      .from('project_auth_settings')
      .upsert({ project_id: project.id, ...authSettings }, { onConflict: 'project_id' });
    if (err) { setError(err.message); setSaving(false); return; }
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  const addDomain = () => {
    const d = domainInput.trim().replace(/^@/, '').toLowerCase();
    if (!d || authSettings.domain_restriction.includes(d)) { setDomainInput(''); return; }
    setAuthSettings(prev => ({ ...prev, domain_restriction: [...prev.domain_restriction, d] }));
    setDomainInput('');
  };

  const removeDomain = (d) => {
    setAuthSettings(prev => ({ ...prev, domain_restriction: prev.domain_restriction.filter(x => x !== d) }));
  };

  const handleRename = async () => {
    if (!project || !newName.trim() || newName === project.name) return;
    setRenaming(true);
    setError('');
    const { error: err } = await supabase
      .from('projects')
      .update({ name: newName.trim() })
      .eq('id', project.id);
    if (err) { setError(err.message); setRenaming(false); return; }
    setProject(prev => ({ ...prev, name: newName.trim() }));
    setRenaming(false);
  };

  const handleDelete = async () => {
    if (!project) return;
    setDeleting(true);
    const { error: err } = await supabase.from('projects').delete().eq('id', project.id);
    if (err) { setError(err.message); setDeleting(false); setShowDeleteModal(false); return; }
    navigate(`/app/${orgSlug}`, { replace: true });
  };

  if (loading) return <Spinner />;
  if (!project) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.textMuted, fontSize: 14, fontFamily: t.font }}>
      Project not found.
    </div>
  );

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 600, margin: '0 auto' }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          {project.name}
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Project settings
        </h1>
      </div>

      <Section title="Authentication">
        <Toggle
          label="Allow Google sign-in"
          description="Members can join via Google OAuth."
          checked={authSettings.allow_google}
          onChange={v => setAuthSettings(prev => ({ ...prev, allow_google: v }))}
        />
        <Toggle
          label="Allow email sign-in"
          description="Members can sign in with email and password."
          checked={authSettings.allow_email}
          onChange={v => setAuthSettings(prev => ({ ...prev, allow_email: v }))}
        />
        <Toggle
          label="Require email confirmation"
          description="New accounts must verify email before accessing this project."
          checked={authSettings.require_email_confirmation}
          onChange={v => setAuthSettings(prev => ({ ...prev, require_email_confirmation: v }))}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <p style={{ fontSize: 12, fontWeight: 500, color: t.textSub, margin: 0 }}>Domain restriction</p>
            <p style={{ fontSize: 11, color: t.textMuted, margin: '2px 0 0' }}>
              Only allow invites from these email domains. Leave empty to allow any domain.
            </p>
          </div>
          {authSettings.domain_restriction.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {authSettings.domain_restriction.map(d => (
                <span key={d} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  padding: '3px 8px', background: t.surface3,
                  borderRadius: t.r.sm, fontSize: 12, color: t.textSub,
                }}>
                  @{d}
                  <button onClick={() => removeDomain(d)}
                    style={{
                      background: 'none', border: 'none', padding: 0,
                      color: t.textMuted, cursor: 'pointer', fontSize: 13, lineHeight: 1,
                    }}>×</button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <DomainInput
              value={domainInput}
              onChange={setDomainInput}
              onEnter={addDomain}
              placeholder="company.com"
            />
            <SaveBtn onClick={addDomain} disabled={!domainInput.trim()}>Add</SaveBtn>
          </div>
        </div>

        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <SaveBtn onClick={handleSaveAuth} busy={saving} disabled={false}>
            {saved ? 'Saved ✓' : saving ? '…' : 'Save changes'}
          </SaveBtn>
        </div>
      </Section>

      <Section title="General">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Avatar</span>
          <ImageUploader
            currentUrl={project.avatar_url}
            storagePath={`projects/${project.id}/avatar`}
            shape="rect"
            size={72}
            onSave={async (url) => {
              await supabase.from('projects').update({ avatar_url: url }).eq('id', project.id);
              setProject(prev => ({ ...prev, avatar_url: url }));
            }}
          />
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Project name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <SettingsInput value={newName} onChange={setNewName} onEnter={handleRename} />
            <SaveBtn onClick={handleRename} busy={renaming} disabled={!newName.trim() || newName === project.name}>
              Rename
            </SaveBtn>
          </div>
        </label>
      </Section>

      <Section title="Danger zone" danger>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>Delete project</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '2px 0 0' }}>
              Permanently deletes all decks in this project.
            </p>
          </div>
          <DangerBtn onClick={() => setShowDeleteModal(true)}>Delete</DangerBtn>
        </div>
      </Section>

      {showDeleteModal && (
        <ConfirmDeleteModal
          title="Delete project"
          name={project.name}
          description={`This will permanently delete "${project.name}" and all its decks. This action cannot be undone.`}
          busy={deleting}
          onConfirm={handleDelete}
          onClose={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}

function Toggle({ label, description, checked, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
      <div>
        <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>{label}</p>
        {description && <p style={{ fontSize: 11, color: t.textMuted, margin: '2px 0 0' }}>{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        style={{
          width: 36, height: 20, borderRadius: 10, border: 'none',
          background: checked ? t.accent : t.surface3,
          cursor: 'pointer', position: 'relative', flexShrink: 0,
          transition: 'background 200ms ease',
        }}
      >
        <span style={{
          position: 'absolute', top: 3, left: checked ? 19 : 3,
          width: 14, height: 14, borderRadius: '50%',
          background: checked ? '#000' : t.textMuted,
          transition: 'left 200ms ease',
        }} />
      </button>
    </div>
  );
}

function DomainInput({ value, onChange, onEnter, placeholder }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
      <span style={{ fontSize: 13, color: t.textMuted }}>@</span>
      <input
        value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
        style={{
          flex: 1, padding: '8px 12px',
          background: t.surface2, border: `1px solid ${focused ? t.accent : t.border}`,
          borderRadius: t.r.md, fontSize: 13, color: t.text,
          fontFamily: t.font, outline: 'none', transition: t.trans,
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </div>
  );
}

function Section({ title, children, danger }) {
  return (
    <div style={{
      background: t.surface1,
      border: `1px solid ${danger ? '#f5656533' : t.border}`,
      borderRadius: t.r['2xl'], padding: '20px 24px',
      marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 16,
    }}>
      <p style={{
        fontSize: 11, fontWeight: 600,
        color: danger ? '#f56565' : t.textMuted,
        textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0,
      }}>{title}</p>
      {children}
    </div>
  );
}

function SettingsInput({ value, onChange, onEnter }) {
  const [focused, setFocused] = useState(false);
  return (
    <input value={value} onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        flex: 1, padding: '8px 12px',
        background: t.surface2, border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md, fontSize: 13, color: t.text,
        fontFamily: t.font, outline: 'none', transition: t.trans,
      }}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
  );
}

function SaveBtn({ children, onClick, busy, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const off = disabled || busy;
  return (
    <button onClick={onClick} disabled={off}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!off) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 16px',
        background: off ? t.surface3 : hov ? t.accentHover : t.accent,
        color: off ? t.textMuted : '#000', border: 'none',
        borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
        fontFamily: t.font, cursor: off ? 'default' : 'pointer',
        transform: pressed && !off ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans, whiteSpace: 'nowrap',
      }}>
      {busy ? '…' : children}
    </button>
  );
}

function DangerBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '7px 16px',
        background: hov ? '#f56565' : 'transparent',
        color: hov ? '#000' : '#f56565',
        border: '1px solid #f56565', borderRadius: t.r.md,
        fontSize: 12, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans, whiteSpace: 'nowrap',
      }}>
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
        animation: 'spin 0.7s linear infinite',
      }} />
    </div>
  );
}
