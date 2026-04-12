import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function AppShell() {
  const { user, signOut } = useAuth();
  const { orgSlug, projectSlug } = useParams();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [projectName, setProjectName] = useState('');
  const [projectAvatarUrl, setProjectAvatarUrl] = useState('');

  useEffect(() => {
    if (!orgSlug) return;
    supabase
      .from('organizations')
      .select('id, name, plan_limits, logo_url')
      .eq('slug', orgSlug)
      .single()
      .then(({ data }) => { if (data) setOrg(data); });
  }, [orgSlug]);

  useEffect(() => {
    if (!projectSlug || !org) { setProjectName(''); setProjectAvatarUrl(''); return; }
    supabase
      .from('projects')
      .select('name, avatar_url')
      .eq('org_id', org.id)
      .eq('slug', projectSlug)
      .single()
      .then(({ data }) => { if (data) { setProjectName(data.name); setProjectAvatarUrl(data.avatar_url || ''); } });
  }, [projectSlug, org]);

  const name    = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const initial = (name[0] || '?').toUpperCase();
  const plan    = org?.plan_limits?.plan ?? 'free';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: t.bg }}>
      {/* Navbar */}
      <style>{`
        @keyframes headerFadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px',
        height: 52,
        background: t.bg,
        borderBottom: `1px solid ${t.border}`,
        flexShrink: 0,
      }}>
        {/* Left: logo + breadcrumbs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ display: 'flex', animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) both' }}>
            <LogoMark size={18} onClick={() => navigate('/app')} />
          </span>
          {org && (
            <>
              <span style={{
                fontSize: 13, color: t.border,
                animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) both',
              }}>/</span>
              <button
                onClick={() => navigate(`/app/${orgSlug}`)}
                style={{
                  background: 'none', border: 'none', padding: 0,
                  cursor: 'pointer', fontFamily: t.font,
                  display: 'flex', alignItems: 'center', gap: 6,
                  animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) 30ms both',
                }}
              >
                {org.logo_url && (
                  <div style={{
                    width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0,
                  }}>
                    <img src={org.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}
                <span style={{ fontSize: 13, fontWeight: 500, color: t.textSub }}>{org.name}</span>
                <span style={{
                  fontSize: 10, fontWeight: 700, color: t.accent,
                  textTransform: 'uppercase', letterSpacing: '0.06em',
                  background: t.accentDim, borderRadius: 4, padding: '1px 5px',
                }}>
                  {plan}
                </span>
              </button>
            </>
          )}
          {projectName && (
            <>
              <span style={{
                fontSize: 13, color: t.border,
                animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) both',
              }}>/</span>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) 30ms both',
              }}>
                {projectAvatarUrl && (
                  <div style={{
                    width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0,
                  }}>
                    <img src={projectAvatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}
                <span style={{ fontSize: 13, fontWeight: 500, color: t.text }}>{projectName}</span>
              </div>
            </>
          )}
        </div>

        {/* Right: avatar + sign out */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) 80ms both',
        }}>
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
