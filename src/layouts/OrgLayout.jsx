import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import { FolderKanban, Users, CreditCard, Settings } from 'lucide-react';

export default function OrgLayout() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [memberCount, setMemberCount] = useState(null);
  const [orgId, setOrgId] = useState(null);

  const isReload = performance.getEntriesByType('navigation')[0]?.type === 'reload';

  const [sidebarIn, setSidebarIn] = useState(isReload);
  useEffect(() => {
    if (isReload) return;
    const r1 = requestAnimationFrame(() => {
      const r2 = requestAnimationFrame(() => setSidebarIn(true));
      return () => cancelAnimationFrame(r2);
    });
    return () => cancelAnimationFrame(r1);
  }, []);

  const onMembers     = location.pathname === `/app/${orgSlug}/members`;
  const onBilling     = location.pathname === `/app/${orgSlug}/billing`;
  const onOrgSettings = location.pathname === `/app/${orgSlug}/settings`;

  useEffect(() => {
    if (!orgSlug) return;
    supabase
      .from('organizations')
      .select('id')
      .eq('slug', orgSlug)
      .single()
      .then(({ data }) => {
        if (!data) return;
        setOrgId(data.id);
        supabase
          .from('org_members')
          .select('user_id', { count: 'exact', head: true })
          .eq('org_id', data.id)
          .then(({ count }) => setMemberCount(count ?? 0));
      });
  }, [orgSlug]);

  const showInviteCta = memberCount === null || memberCount < 5;

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <aside style={{
        width: 240, flexShrink: 0,
        background: t.bg, borderRight: `1px solid ${t.border}`,
        display: 'flex', flexDirection: 'column',
        padding: '7px 0', overflowY: 'auto',
        opacity: sidebarIn ? 1 : 0,
        transform: sidebarIn ? 'translateX(0)' : 'translateX(-12px)',
        transition: sidebarIn ? 'opacity 220ms cubic-bezier(0.23,1,0.32,1), transform 220ms cubic-bezier(0.23,1,0.32,1)' : 'none',
      }}>
        <div style={{ flex: 1 }}>
          <SidebarItem
            label="Projects"
            icon={<FolderKanban size={15} />}
            active={!onMembers && !onBilling && !onOrgSettings}
            onClick={() => navigate(`/app/${orgSlug}`)}
          />
          <SidebarItem
            label="Team"
            icon={<Users size={15} />}
            active={onMembers}
            onClick={() => navigate(`/app/${orgSlug}/members`)}
          />
          <SidebarItem
            label="Billing"
            icon={<CreditCard size={15} />}
            active={onBilling}
            onClick={() => navigate(`/app/${orgSlug}/billing`)}
          />
          <SidebarItem
            label="Organization settings"
            icon={<Settings size={15} />}
            active={onOrgSettings}
            onClick={() => navigate(`/app/${orgSlug}/settings`)}
          />
        </div>

        <div style={{ opacity: showInviteCta ? 1 : 0, transition: 'opacity 150ms ease', pointerEvents: memberCount !== null && memberCount >= 5 ? 'none' : 'auto' }}>
          <InviteTeamCta orgSlug={orgSlug} orgId={orgId} user={user} />
        </div>
      </aside>

      <main style={{ flex: 1, overflow: 'auto' }}>
        <PageTransition locationKey={location.pathname}>
          <Outlet />
        </PageTransition>
      </main>
    </div>
  );
}

function InviteTeamCta({ orgSlug, orgId, user }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleCopy = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const token = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase
        .from('invitations')
        .insert({
          token,
          email: `invite+${token.slice(0, 8)}@placeholder.local`,
          org_id: orgId,
          role: 'member',
          expires_at: expiresAt,
          created_by: user?.id,
        });
      if (!error) {
        const link = `${window.location.origin}/invite/${token}`;
        await navigator.clipboard.writeText(link).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      margin: '8px 8px 8px',
      padding: '12px 12px',
      background: t.surface1,
      border: `1px solid ${t.border}`,
      borderRadius: t.r.xl,
    }}>
      <p style={{ fontSize: 12, fontWeight: 600, color: t.text, margin: '0 0 3px' }}>
        Invite your team
      </p>
      <p style={{ fontSize: 11, color: t.textMuted, margin: '0 0 10px', lineHeight: 1.4 }}>
        Share a link to bring your colleagues in.
      </p>
      <CopyLinkBtn onClick={handleCopy} copied={copied} busy={busy} />
    </div>
  );
}

function CopyLinkBtn({ onClick, copied, busy }) {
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
        width: '100%', padding: '6px 10px',
        background: copied ? t.accentAlpha20 : hov ? t.surface3 : t.surface2,
        border: `1px solid ${copied ? 'var(--accent-alpha-40)' : hov ? t.borderHover : t.border}`,
        borderRadius: t.r.md,
        fontSize: 12, fontWeight: 500,
        color: copied ? t.accent : t.textSub,
        fontFamily: t.font, cursor: busy ? 'default' : 'pointer',
        transform: pressed && !busy ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
      }}
    >
      {copied ? (
        <>
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2 6L4.5 8.5L10 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Copied!
        </>
      ) : (
        <>
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <rect x="4" y="1" width="7" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.2"/>
            <path d="M1 4v6a1 1 0 001 1h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
          </svg>
          Copy invite link
        </>
      )}
    </button>
  );
}

function PageTransition({ locationKey, children }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const r1 = requestAnimationFrame(() => {
      const r2 = requestAnimationFrame(() => setReady(true));
      return () => cancelAnimationFrame(r2);
    });
    return () => cancelAnimationFrame(r1);
  }, [locationKey]);
  return (
    <div style={{
      opacity: ready ? 1 : 0,
      transform: ready ? 'translateY(0)' : 'translateY(8px)',
      transition: ready ? 'opacity 250ms cubic-bezier(0.23,1,0.32,1), transform 250ms cubic-bezier(0.23,1,0.32,1)' : 'none',
    }}>
      {children}
    </div>
  );
}

function SidebarItem({ label, active, onClick, icon, indent }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        width: 'calc(100% - 16px)', margin: '1px 8px',
        padding: indent ? '6px 10px 6px 24px' : '8px 12px',
        background: active ? t.surface3 : hov ? t.surface2 : 'transparent',
        border: 'none',
        borderRadius: t.r.lg,
        color: active ? t.text : hov ? t.textSub : (indent ? t.textMuted : t.textSub),
        fontSize: indent ? 12 : 14,
        fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: 'background 150ms ease, color 150ms ease',
      }}
    >
      {icon && <span style={{ display: 'flex', opacity: active ? 1 : 0.6, transition: 'opacity 150ms ease' }}>{icon}</span>}
      {label}
    </button>
  );
}
