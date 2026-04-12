import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import ImageUploader from '../components/ImageUploader';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

export default function OrgSettings() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [projectCount, setProjectCount] = useState(0);
  const [memberCount, setMemberCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const savedTimerRef = useRef(null);

  useEffect(() => {
    if (!orgSlug || !user) return;
    async function load() {
      setLoading(true);
      const { data: orgData } = await supabase
        .from('organizations')
        .select('id, name, slug, plan, plan_limits, logo_url')
        .eq('slug', orgSlug)
        .single();
      if (!orgData) { setLoading(false); return; }
      setOrg(orgData);
      setName(orgData.name);

      const [{ count: pc }, { count: mc }] = await Promise.all([
        supabase.from('projects').select('id', { count: 'exact', head: true }).eq('org_id', orgData.id),
        supabase.from('org_members').select('user_id', { count: 'exact', head: true }).eq('org_id', orgData.id),
      ]);
      setProjectCount(pc ?? 0);
      setMemberCount(mc ?? 0);
      setLoading(false);
    }
    load();
  }, [orgSlug, user]);

  useEffect(() => {
    return () => { if (savedTimerRef.current) clearTimeout(savedTimerRef.current); };
  }, []);

  const handleSaveName = async () => {
    if (!org || !name.trim() || name === org.name) return;
    setSaving(true);
    setError('');
    const { error: err } = await supabase
      .from('organizations')
      .update({ name: name.trim() })
      .eq('id', org.id);
    if (err) { setError(err.message); setSaving(false); return; }
    setOrg(prev => ({ ...prev, name: name.trim() }));
    setSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    const { error: err } = await supabase.from('organizations').delete().eq('id', org.id);
    if (err) { setError(err.message); setDeleting(false); setShowDeleteModal(false); return; }
    navigate('/app', { replace: true });
  };

  if (loading) return <Spinner />;
  if (!org) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: t.textMuted, fontSize: 14, fontFamily: t.font }}>
      Organization not found.
    </div>
  );

  const limits = org.plan_limits || { max_projects: 1, max_members: 5 };

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 600, margin: '0 auto' }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          Organization
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Settings
        </h1>
      </div>

      <Section title="General">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Logo</span>
          <ImageUploader
            currentUrl={org.logo_url}
            storagePath={`orgs/${org.id}/logo`}
            shape="rect"
            size={72}
            onSave={async (url) => {
              await supabase.from('organizations').update({ logo_url: url }).eq('id', org.id);
              setOrg(prev => ({ ...prev, logo_url: url }));
            }}
          />
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Organization name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <SettingsInput value={name} onChange={setName} onEnter={handleSaveName} />
            <SaveBtn onClick={handleSaveName} busy={saving} disabled={!name.trim() || name === org.name}>
              {saved ? 'Saved' : 'Save'}
            </SaveBtn>
          </div>
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Slug</span>
          <span style={{ fontSize: 13, color: t.textMuted, fontFamily: 'monospace' }}>{org.slug}</span>
        </div>
        {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
      </Section>

      <Section title="Plan">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <span style={{ fontSize: 13, color: t.text, fontWeight: 600, textTransform: 'capitalize' }}>{org.plan}</span>
          <PlanBadge plan={org.plan} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <LimitBar label="Projects" used={projectCount} max={limits.max_projects} />
          <LimitBar label="Members" used={memberCount} max={limits.max_members} />
        </div>
      </Section>

      <Section title="Danger zone" danger>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 13, color: t.text, margin: 0, fontWeight: 500 }}>Delete organization</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '2px 0 0' }}>
              Permanently deletes all projects, decks, and members.
            </p>
          </div>
          <DangerBtn onClick={() => setShowDeleteModal(true)}>Delete</DangerBtn>
        </div>
      </Section>

      {showDeleteModal && (
        <ConfirmDeleteModal
          title="Delete organization"
          name={org.name}
          description={`This will permanently delete "${org.name}", all its projects, decks, and remove all members. This action cannot be undone.`}
          busy={deleting}
          onConfirm={handleDelete}
          onClose={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}

function Section({ title, children, danger }) {
  return (
    <div style={{
      background: t.surface1,
      border: `1px solid ${danger ? '#f5656533' : t.border}`,
      borderRadius: t.r['2xl'],
      padding: '20px 24px',
      marginBottom: 16,
      display: 'flex', flexDirection: 'column', gap: 16,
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
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        flex: 1, padding: '8px 12px',
        background: t.surface2, border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md,
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none', transition: t.trans,
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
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
      {busy ? '...' : children}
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
        border: '1px solid #f56565',
        borderRadius: t.r.md, fontSize: 12, fontWeight: 600,
        fontFamily: t.font, cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans, whiteSpace: 'nowrap',
      }}>
      {children}
    </button>
  );
}

function PlanBadge({ plan }) {
  const colors = {
    free:       { bg: t.surface3, color: t.textSub },
    pro:        { bg: '#5aa8f533', color: '#5aa8f5' },
    enterprise: { bg: t.accent + '22', color: t.accent },
  };
  const c = colors[plan] ?? colors.free;
  return (
    <span style={{
      padding: '2px 8px', borderRadius: t.r.sm,
      background: c.bg, color: c.color,
      fontSize: 11, fontWeight: 600, textTransform: 'capitalize',
    }}>{plan}</span>
  );
}

function LimitBar({ label, used, max }) {
  const pct = max === 0 ? 0 : Math.min(100, Math.round((used / max) * 100));
  const color = pct >= 100 ? '#f56565' : pct >= 80 ? '#f6ad55' : t.accent;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontSize: 12, color: t.textSub }}>{label}</span>
        <span style={{ fontSize: 11, color: t.textMuted }}>{used} / {max === -1 ? '∞' : max}</span>
      </div>
      {max !== -1 && (
        <div style={{ height: 4, background: t.surface3, borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 500ms ease' }} />
        </div>
      )}
    </div>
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
