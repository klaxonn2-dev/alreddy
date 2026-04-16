import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';
import UserMenu from '../components/UserMenu';
import Button from '../components/Button';
import Input from '../components/Input';

function generateSlug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'item';
  const rand = Math.random().toString(36).slice(2, 7);
  return `${base}-${rand}`;
}

export default function OnboardingPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const name    = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const initial = (name[0] || '?').toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };
  const [step, setStep] = useState(1);
  const [orgName, setOrgName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!orgName.trim() || !projectName.trim()) return;
    setBusy(true);
    setError('');
    const orgSlug     = generateSlug(orgName.trim());
    const projectSlug = generateSlug(projectName.trim());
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
        padding: '0 16px', height: 52,
      }}>
        <LogoMark size={22} onClick={() => navigate('/')} />
        <UserMenu user={user} initial={initial} onSignOut={handleSignOut} />
      </div>

<div style={{
        width: 400, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', gap: 28,
        animation: 'contentIn 180ms ease both',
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
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Organization name</span>
            <Input value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Acme Inc." autoFocus />
          </label>
        ) : (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Project name</span>
            <Input value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="My first project" autoFocus />
          </label>
        )}

        {error && (
          <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Button variant="ghost" onClick={() => navigate('/app')} disabled={busy}>Cancel</Button>
          <div style={{ display: 'flex', gap: 8 }}>
            {step === 2 && (
              <Button variant="secondary" onClick={() => setStep(1)} disabled={busy}>Back</Button>
            )}
            {step === 1 ? (
              <Button onClick={() => setStep(2)} disabled={!orgName.trim()}>Next →</Button>
            ) : (
              <Button onClick={handleCreate} disabled={!projectName.trim()} busy={busy}>
                Create workspace
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

