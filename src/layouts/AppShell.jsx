import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function AppShell() {
  const { user, signOut } = useAuth();
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const [orgName, setOrgName] = useState('');

  useEffect(() => {
    if (!orgSlug) return;
    supabase
      .from('organizations')
      .select('name')
      .eq('slug', orgSlug)
      .single()
      .then(({ data }) => { if (data) setOrgName(data.name); });
  }, [orgSlug]);

  const name    = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const initial = (name[0] || '?').toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: t.bg }}>
      {/* Navbar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px',
        height: 52,
        background: t.bg,
        borderBottom: `1px solid ${t.border}`,
        flexShrink: 0,
      }}>
        {/* Left: logo + org name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LogoMark size={18} onClick={() => navigate(orgSlug ? `/app/${orgSlug}` : '/app')} />
          {orgName && (
            <>
              <span style={{ fontSize: 13, color: t.border }}>/</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: t.textSub }}>{orgName}</span>
            </>
          )}
        </div>

        {/* Right: avatar + sign out */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 28, height: 28, borderRadius: '50%',
            background: t.accent + '33',
            border: `1.5px solid ${t.accent}66`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 11, fontWeight: 700, color: t.accent, fontFamily: t.font,
            overflow: 'hidden',
          }}>
            {user?.user_metadata?.avatar_url
              ? <img src={user.user_metadata.avatar_url} alt=""
                  style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
              : initial}
          </div>
          <SignOutBtn onClick={handleSignOut} />
        </div>
      </header>

      {/* Page content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <Outlet />
      </div>
    </div>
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
