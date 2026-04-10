import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function OnboardingPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };
  const [step, setStep] = useState(1);
  const [orgName, setOrgName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const orgSlug = toSlug(orgName);
  const projectSlug = toSlug(projectName);

  const handleCreate = async () => {
    if (!orgName.trim() || !projectName.trim()) return;
    setBusy(true);
    setError('');
    try {
      // 1. Create org via RPC (bypasses SECURITY DEFINER JWT context issue)
      const { data: orgRows, error: orgErr } = await supabase
        .rpc('create_org', { p_slug: orgSlug, p_name: orgName.trim() });
      if (orgErr) throw orgErr;
      const org = orgRows?.[0];
      if (!org) throw new Error('Failed to create organization.');

      // 2. Create first project
      const { data: project, error: projErr } = await supabase
        .from('projects')
        .insert({ slug: projectSlug, org_id: org.id, name: projectName.trim(), created_by: user.id })
        .select('id, slug')
        .single();
      if (projErr) throw projErr;

      // 3. Add creator as project admin
      const { error: pmErr } = await supabase
        .from('project_members')
        .insert({ project_id: project.id, user_id: user.id, role: 'admin', invited_by: user.id });
      if (pmErr) throw pmErr;

      navigate(`/app/${org.slug}/${project.slug}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: '100dvh', background: t.bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: t.font, position: 'relative',
    }}>
      {/* Top bar */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', height: 52,
      }}>
        <LogoMark size={18} />
        <SignOutBtn onClick={handleSignOut} />
      </div>

      <div style={{
        width: 400, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', gap: 28,
      }}>
        {/* Header */}
        <div>
          <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 6px' }}>
            Step {step} of 2
          </p>
          <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
            {step === 1 ? 'Name your workspace' : 'Name your first project'}
          </h2>
          <p style={{ fontSize: 13, color: t.textSub, margin: '8px 0 0' }}>
            {step === 1
              ? 'This is your organization — your team will see this name.'
              : 'Projects hold your decks and presentations.'}
          </p>
        </div>

        {/* Input */}
        {step === 1 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <OField
              label="Organization name"
              value={orgName}
              onChange={setOrgName}
              placeholder="Acme Inc."
              autoFocus
            />
            {orgName && (
              <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
                URL: {window.location.host}/app/<strong style={{ color: t.textSub }}>{orgSlug || '…'}</strong>
              </p>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <OField
              label="Project name"
              value={projectName}
              onChange={setProjectName}
              placeholder="My first project"
              autoFocus
            />
            {projectName && (
              <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
                URL: …/<strong style={{ color: t.textSub }}>{projectSlug || '…'}</strong>
              </p>
            )}
          </div>
        )}

        {error && (
          <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {step === 2 && (
            <GhostBtn onClick={() => setStep(1)} disabled={busy}>Back</GhostBtn>
          )}
          {step === 1 ? (
            <PrimaryBtn
              onClick={() => setStep(2)}
              disabled={!orgSlug}
            >
              Next →
            </PrimaryBtn>
          ) : (
            <PrimaryBtn
              onClick={handleCreate}
              disabled={!projectSlug || busy}
            >
              {busy ? 'Creating…' : 'Create workspace'}
            </PrimaryBtn>
          )}
        </div>
      </div>
    </div>
  );
}

function OField({ label, value, onChange, placeholder, autoFocus }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>{label}</span>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        style={{
          background: t.surface2, border: `1px solid ${t.border}`,
          borderRadius: t.r.md, padding: '9px 12px',
          fontSize: 14, color: t.text, fontFamily: t.font,
          outline: 'none', width: '100%',
        }}
        onFocus={e => { e.target.style.borderColor = t.accent; }}
        onBlur={e => { e.target.style.borderColor = t.border; }}
      />
    </label>
  );
}

function PrimaryBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '9px 20px',
        background: disabled ? t.surface3 : hov ? t.accentHover : t.accent,
        color: disabled ? t.textMuted : '#000',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}

function SignOutBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '4px 12px',
        background: hov ? t.surface2 : 'transparent',
        color: hov ? t.textSub : t.textMuted,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.md,
        cursor: 'pointer', fontSize: 12, fontFamily: t.font,
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      Sign out
    </button>
  );
}

function GhostBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '9px 16px',
        background: hov ? t.surface2 : 'transparent',
        color: t.textSub,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}
