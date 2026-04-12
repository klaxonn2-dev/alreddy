import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';
import { useImageColor } from '../hooks/useImageColor';

export default function OrgsPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('org_members')
      .select('org_id, role, joined_at, organizations(id, slug, name, logo_url)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true })
      .then(({ data }) => {
        if (data) setOrgs(data.map(r => ({ ...r.organizations, role: r.role })));
        setLoading(false);
      });
  }, [user, navigate]);

  const name    = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const initial = (name[0] || '?').toUpperCase();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: t.bg }}>
      <style>{`
        @keyframes headerFadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      {/* Navbar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', height: 52,
        background: t.bg, borderBottom: `1px solid ${t.border}`,
        flexShrink: 0,
      }}>
        <LogoMark size={18} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, animation: 'headerFadeIn 200ms cubic-bezier(0.23,1,0.32,1) 80ms both' }}>
          <div style={{
            width: 28, height: 28, borderRadius: '50%',
            background: t.accent + '33', border: `1.5px solid ${t.accent}66`,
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

      {/* Content */}
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', padding: '60px 24px 80px' }}>
        <div style={{ width: '100%', maxWidth: 560, fontFamily: t.font }}>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 8px',
            animation: 'fadeUp 250ms cubic-bezier(0.23,1,0.32,1) both',
          }}>
            Organizations
          </p>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 32, animation: 'fadeUp 250ms cubic-bezier(0.23,1,0.32,1) 40ms both' }}>
            <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
              Your organizations
            </h1>
            <NewOrgBtn onClick={() => navigate('/app/new')} />
          </div>

          {loading ? (
            <OrgSkeletons />
          ) : orgs.length === 0 ? (
            <div style={{ color: t.textMuted, fontSize: 14 }}>No organizations yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {orgs.map((org, i) => (
                <OrgRow key={org.id} org={org} delay={i * 50} onClick={() => navigate(`/app/${org.slug}`)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function OrgRow({ org, delay, onClick }) {
  const [hov, setHov] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const accentColor = useImageColor(org.logo_url);

  useEffect(() => {
    const id = setTimeout(() => setRevealed(true), delay);
    return () => clearTimeout(id);
  }, [delay]);

  const bg = accentColor
    ? `linear-gradient(90deg, rgba(${accentColor},${hov ? 0.16 : 0.11}) 0%, ${hov ? t.surface2 : t.surface1} 55%)`
    : (hov ? t.surface2 : t.surface1);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        width: '100%', padding: '16px 20px',
        background: bg,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        opacity: revealed ? 1 : 0,
        transform: `translateY(${revealed ? 0 : 8}px)`,
        transition: `opacity 400ms ${t.ease}, transform 400ms ${t.ease}, background 200ms ${t.ease}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{
          width: 36, height: 36, borderRadius: t.r.lg,
          background: org.logo_url ? 'transparent' : t.accentDim,
          border: `1px solid ${org.logo_url ? t.border : `${t.accent}33`}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 15, fontWeight: 700, color: t.accent, flexShrink: 0,
          overflow: 'hidden',
        }}>
          {org.logo_url
            ? <img src={org.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : org.name[0].toUpperCase()
          }
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{org.name}</div>
          <div style={{ fontSize: 11, color: t.textMuted, marginTop: 2 }}>{org.role}</div>
        </div>
      </div>
      <span style={{ fontSize: 16, color: t.textMuted }}>→</span>
    </button>
  );
}

function NewOrgBtn({ onClick }) {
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
        padding: '8px 16px',
        background: hov ? t.accentHover : t.accent,
        color: '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      + New organization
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

function OrgSkeletons() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <style>{`@keyframes shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(200%)} }`}</style>
      {[0, 1].map(i => (
        <div key={i} style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'], padding: '16px 20px',
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: t.r.lg,
            background: t.surface3, flexShrink: 0,
            position: 'relative', overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute', inset: 0,
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
              animation: `shimmer 1.8s ${i * 0.2}s linear infinite`,
            }} />
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {['50%', '30%'].map((w, j) => (
              <div key={j} style={{
                width: w, height: j === 0 ? 14 : 11,
                borderRadius: t.r.sm, background: t.surface3,
                position: 'relative', overflow: 'hidden',
              }}>
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
                  animation: `shimmer 1.8s ${i * 0.2 + j * 0.1}s linear infinite`,
                }} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
