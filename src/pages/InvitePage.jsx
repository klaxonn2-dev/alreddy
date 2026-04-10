import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function InvitePage() {
  const { token } = useParams();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [inv, setInv] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | valid | expired | accepted | error
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`, { replace: true });
      return;
    }
    supabase
      .from('invitations')
      .select('*, organizations!inner(id, slug, name), projects(id, slug, name)')
      .eq('token', token)
      .single()
      .then(({ data, error }) => {
        if (error || !data) { setStatus('error'); return; }
        if (data.accepted_at) { setStatus('accepted'); setInv(data); return; }
        if (new Date(data.expires_at) < new Date()) { setStatus('expired'); return; }
        setInv(data);
        setStatus('valid');
      });
  }, [token, user, authLoading, navigate, location.pathname]);

  const handleAccept = async () => {
    if (!inv || busy) return;
    setBusy(true);
    const orgId = inv.organizations.id;
    const orgSlug = inv.organizations.slug;

    const orgRole = ['owner', 'admin', 'member'].includes(inv.role) ? inv.role : 'member';
    const projectRole = ['admin', 'copresenter', 'viewer'].includes(inv.role) ? inv.role : 'viewer';

    const { error: orgMemberErr } = await supabase.from('org_members').upsert(
      { org_id: orgId, user_id: user.id, role: orgRole, joined_at: new Date().toISOString() },
      { onConflict: 'org_id,user_id' }
    );
    if (orgMemberErr) {
      console.error('Failed to join org:', orgMemberErr);
      setStatus('error');
      setBusy(false);
      return;
    }

    if (inv.project_id) {
      const { error: projMemberErr } = await supabase.from('project_members').upsert(
        { project_id: inv.project_id, user_id: user.id, role: projectRole, invited_by: inv.created_by, joined_at: new Date().toISOString() },
        { onConflict: 'project_id,user_id' }
      );
      if (projMemberErr) {
        console.error('Failed to join project:', projMemberErr);
        setStatus('error');
        setBusy(false);
        return;
      }
    }

    // Only stamp accepted_at after all membership operations succeed
    await supabase.from('invitations').update({ accepted_at: new Date().toISOString() }).eq('id', inv.id);

    navigate(`/app/${orgSlug}`, { replace: true });
  };

  return (
    <div style={{
      minHeight: '100dvh', background: t.bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: t.font,
    }}>
      <div style={{
        width: 380, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24,
      }}>
        <LogoMark size={24} />

        {status === 'loading' && (
          <>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <div style={{
              width: 18, height: 18, borderRadius: '50%',
              border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
              animation: 'spin 0.7s linear infinite',
            }} />
          </>
        )}

        {status === 'error' && (
          <StatusCard
            title="Invite not found"
            body="This invitation link is invalid or has already been used."
            action="Go home"
            onAction={() => navigate('/')}
          />
        )}

        {status === 'expired' && (
          <StatusCard
            title="Invite expired"
            body="This invitation link has expired. Ask your admin to send a new one."
            action="Go home"
            onAction={() => navigate('/')}
          />
        )}

        {status === 'accepted' && inv && (
          <StatusCard
            title="Already accepted"
            body={`You've already joined ${inv.organizations.name}.`}
            action="Open workspace"
            onAction={() => navigate(`/app/${inv.organizations.slug}`)}
          />
        )}

        {status === 'valid' && inv && (
          <>
            <div style={{ textAlign: 'center' }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: t.text, margin: '0 0 8px', letterSpacing: '-0.02em' }}>
                You're invited to join
              </h2>
              <p style={{ fontSize: 18, fontWeight: 600, color: t.accent, margin: 0 }}>
                {inv.organizations.name}
              </p>
              {inv.projects && (
                <p style={{ fontSize: 13, color: t.textSub, margin: '6px 0 0' }}>
                  Project: {inv.projects.name}
                </p>
              )}
              <p style={{ fontSize: 12, color: t.textMuted, margin: '6px 0 0' }}>
                Role: <strong style={{ color: t.textSub }}>{inv.role}</strong>
              </p>
            </div>

            <AcceptBtn onClick={handleAccept} busy={busy} />

            <p style={{ fontSize: 11, color: t.textMuted, textAlign: 'center', margin: 0 }}>
              Accepting as <strong style={{ color: t.textSub }}>{user?.email}</strong>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function StatusCard({ title, body, action, onAction }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
      <div>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: t.text, margin: '0 0 8px' }}>{title}</h2>
        <p style={{ fontSize: 13, color: t.textSub, margin: 0 }}>{body}</p>
      </div>
      <ActionBtn onClick={onAction}>{action}</ActionBtn>
    </div>
  );
}

function AcceptBtn({ onClick, busy }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={busy}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!busy) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        width: '100%', padding: '11px 0',
        background: busy ? t.surface3 : hov ? t.accentHover : t.accent,
        color: busy ? t.textMuted : '#000',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 14, fontWeight: 600, fontFamily: t.font,
        cursor: busy ? 'default' : 'pointer',
        transform: pressed && !busy ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {busy ? 'Joining\u2026' : 'Accept invitation'}
    </button>
  );
}

function ActionBtn({ children, onClick }) {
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
        padding: '9px 20px',
        background: hov ? t.surface3 : t.surface2,
        color: t.text, border: `1px solid ${t.border}`,
        borderRadius: t.r.lg, fontSize: 13, fontWeight: 500,
        fontFamily: t.font, cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}
