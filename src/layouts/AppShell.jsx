import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function AppShell() {
  const { user, signOut } = useAuth();
  const { orgSlug, projectSlug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [projectName, setProjectName] = useState('');
  const [projectAvatarUrl, setProjectAvatarUrl] = useState('');
  const [orgs, setOrgs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [openPicker, setOpenPicker] = useState(null); // null | 'org' | 'project'

  useEffect(() => {
    if (!orgSlug) return;
    supabase
      .from('organizations')
      .select('id, name, plan_limits, logo_url, slug')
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

  // Load all user orgs for switcher
  useEffect(() => {
    if (!user) return;
    supabase
      .from('org_members')
      .select('organizations(id, slug, name, logo_url)')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (data) setOrgs(data.map(r => r.organizations).filter(Boolean));
      });
  }, [user]);

  // Load all projects in current org for switcher
  useEffect(() => {
    if (!org) { setProjects([]); return; }
    supabase
      .from('projects')
      .select('id, slug, name, avatar_url')
      .eq('org_id', org.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => { if (data) setProjects(data); });
  }, [org]);

  const name    = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const initial = (name[0] || '?').toUpperCase();
  const plan    = org?.plan_limits?.plan ?? 'free';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: t.bg }}>
      <style>{`
        @keyframes headerFadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes breadcrumbIn {
          from { opacity: 0; transform: translateX(8px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes pageIn {
          from { opacity: 0; }
          to   { opacity: 1; }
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
          <LogoMark size={18} onClick={() => navigate('/app')} />

          {org && (
            <>
              <span style={{
                fontSize: 13, color: t.border,
                animation: 'breadcrumbIn 200ms cubic-bezier(0.23,1,0.32,1) 20ms both',
              }}>/</span>
              <div style={{
                position: 'relative',
                animation: 'breadcrumbIn 200ms cubic-bezier(0.23,1,0.32,1) 40ms both',
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <BreadcrumbBtn onClick={() => navigate(`/app/${orgSlug}`)}>
                  {org.logo_url && (
                    <div style={{ width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
                      <img src={org.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  )}
                  {org.name}
                  <span style={{
                    fontSize: 10, fontWeight: 700, color: t.accent,
                    textTransform: 'uppercase', letterSpacing: '0.06em',
                    background: t.accentDim, borderRadius: 4, padding: '1px 5px',
                  }}>
                    {plan}
                  </span>
                </BreadcrumbBtn>
                {orgs.length > 1 && (
                  <ChevronBtn
                    active={openPicker === 'org'}
                    onClick={() => setOpenPicker(prev => prev === 'org' ? null : 'org')}
                  />
                )}
                {openPicker === 'org' && (
                  <SwitcherDropdown
                    items={orgs}
                    currentSlug={orgSlug}
                    onSelect={(slug) => { setOpenPicker(null); navigate(`/app/${slug}`); }}
                    onClose={() => setOpenPicker(null)}
                  />
                )}
              </div>
            </>
          )}

          {projectName && (
            <>
              <span style={{
                fontSize: 13, color: t.border,
                animation: 'breadcrumbIn 200ms cubic-bezier(0.23,1,0.32,1) 60ms both',
              }}>/</span>
              <div style={{
                position: 'relative',
                animation: 'breadcrumbIn 200ms cubic-bezier(0.23,1,0.32,1) 80ms both',
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <BreadcrumbBtn onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)}>
                  {projectAvatarUrl && (
                    <div style={{ width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
                      <img src={projectAvatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  )}
                  {projectName}
                </BreadcrumbBtn>
                {projects.length > 1 && (
                  <ChevronBtn
                    active={openPicker === 'project'}
                    onClick={() => setOpenPicker(prev => prev === 'project' ? null : 'project')}
                  />
                )}
                {openPicker === 'project' && (
                  <SwitcherDropdown
                    items={projects}
                    currentSlug={projectSlug}
                    onSelect={(slug) => { setOpenPicker(null); navigate(`/app/${orgSlug}/${slug}`); }}
                    onClose={() => setOpenPicker(null)}
                  />
                )}
              </div>
            </>
          )}
        </div>

        {/* Right: avatar + sign out */}
        <UserMenu user={user} initial={initial} onSignOut={handleSignOut} />
      </header>

      {/* Page content */}
      <div
        key={location.pathname}
        style={{
          flex: 1, display: 'flex', overflow: 'hidden',
          animation: 'pageIn 180ms cubic-bezier(0.23,1,0.32,1) both',
        }}
      >
        <Outlet />
      </div>
    </div>
  );
}

function BreadcrumbBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', padding: 0,
        cursor: 'pointer', fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        fontSize: 13, fontWeight: 500,
        color: hov ? t.text : t.textSub,
        transition: 'color 150ms ease',
      }}
    >
      {children}
    </button>
  );
}

function ChevronBtn({ active, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onPointerDown={e => e.stopPropagation()}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 20, height: 20, borderRadius: t.r.sm,
        background: active ? t.accentDim : hov ? t.surface2 : 'transparent',
        border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0,
        transition: 'background 150ms',
      }}
    >
      <svg
        width="12" height="12" viewBox="0 0 12 12" fill="none"
        style={{
          color: active ? t.accent : hov ? t.textSub : t.textMuted,
          transition: 'color 150ms, transform 150ms cubic-bezier(0.23,1,0.32,1)',
          transform: active ? 'rotate(180deg)' : 'rotate(0deg)',
        }}
      >
        <path d="M2.5 4.5L6 2.5L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M2.5 7.5L6 9.5L9.5 7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}

function SwitcherDropdown({ items, currentSlug, onSelect, onClose }) {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      style={{
        position: 'absolute', top: 'calc(100% + 8px)', left: 0,
        zIndex: 200,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        padding: 6,
        minWidth: 200,
        boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'scale(1)' : 'scale(0.95)',
        transformOrigin: 'top left',
        transition: 'opacity 180ms cubic-bezier(0.23,1,0.32,1), transform 180ms cubic-bezier(0.23,1,0.32,1)',
        fontFamily: t.font,
      }}
    >
      {items.map(item => (
        <SwitcherItem
          key={item.id}
          item={item}
          isActive={item.slug === currentSlug}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function SwitcherItem({ item, isActive, onSelect }) {
  const [hov, setHov] = useState(false);
  const avatarSrc = item.logo_url || item.avatar_url || null;
  return (
    <button
      onClick={() => onSelect(item.slug)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        width: '100%', padding: '7px 10px',
        background: 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        transition: 'color 150ms',
      }}
    >
      <div style={{
        width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0,
        background: avatarSrc ? 'transparent' : t.accentDim,
        border: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 700, color: t.accent,
      }}>
        {avatarSrc
          ? <img src={avatarSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : (item.name[0] || '?').toUpperCase()
        }
      </div>
      <span style={{
        fontSize: 13, flex: 1,
        color: (hov || isActive) ? t.text : t.textSub,
        fontWeight: isActive ? 600 : 400,
        transition: 'color 150ms',
      }}>
        {item.name}
      </span>
      {isActive && (
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M2 6L4.5 8.5L10 3" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )}
    </button>
  );
}

function UserMenu({ user, initial, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) {
      const id = requestAnimationFrame(() => setMounted(true));
      return () => cancelAnimationFrame(id);
    } else {
      setMounted(false);
    }
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(prev => !prev)}
        onPointerDown={e => e.stopPropagation()}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          width: 28, height: 28, borderRadius: '50%',
          background: hov ? t.surface2 : t.surface1,
          border: `1px solid ${hov ? t.borderHover : t.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 700, color: t.textMuted, fontFamily: t.font,
          overflow: 'hidden', cursor: 'pointer', padding: 0, flexShrink: 0,
          transition: 'background 150ms, border-color 150ms',
        }}
      >
        {user?.user_metadata?.avatar_url
          ? <img src={user.user_metadata.avatar_url} alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
          : initial}
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0,
          zIndex: 200,
          background: t.surface1,
          border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'],
          padding: 6,
          minWidth: 160,
          boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          opacity: mounted ? 1 : 0,
          transform: mounted ? 'scale(1)' : 'scale(0.95)',
          transformOrigin: 'top right',
          transition: 'opacity 180ms cubic-bezier(0.23,1,0.32,1), transform 180ms cubic-bezier(0.23,1,0.32,1)',
          fontFamily: t.font,
        }}>
          {user?.email && (
            <p style={{
              fontSize: 11, color: t.textMuted,
              margin: '4px 10px 6px', paddingBottom: 6,
              borderBottom: `1px solid ${t.border}`,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>{user.email}</p>
          )}
          <ThemeMenuItem />
          <UserMenuItem onClick={() => { setOpen(false); setConfirmingSignOut(true); }} danger>
            Sign out
          </UserMenuItem>
        </div>
      )}

      {confirmingSignOut && (
        <SignOutConfirm
          onConfirm={onSignOut}
          onClose={() => setConfirmingSignOut(false)}
        />
      )}
    </div>
  );
}

function SignOutConfirm({ onConfirm, onClose }) {
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: t.font,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: t.surface1,
          border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'],
          padding: '24px 28px',
          width: 320,
          boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
        }}
      >
        <p style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: '0 0 8px' }}>Sign out?</p>
        <p style={{ fontSize: 13, color: t.textMuted, margin: '0 0 20px', lineHeight: 1.5 }}>
          You'll need to sign in again to access your organizations.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <CancelBtn onClick={onClose}>Cancel</CancelBtn>
          <ConfirmBtn onClick={onConfirm}>Sign out</ConfirmBtn>
        </div>
      </div>
    </div>
  );
}

function CancelBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{
        padding: '7px 16px',
        background: hov ? t.surface2 : 'transparent',
        color: t.textSub, border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.md, fontSize: 13, fontWeight: 500,
        fontFamily: t.font, cursor: 'pointer', transition: t.trans,
      }}
    >{children}</button>
  );
}

function ConfirmBtn({ children, onClick }) {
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
        background: hov ? '#e05252' : '#f56565',
        color: '#fff', border: 'none',
        borderRadius: t.r.md, fontSize: 13, fontWeight: 600,
        fontFamily: t.font, cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >{children}</button>
  );
}

function ThemeMenuItem() {
  const { theme, setTheme } = useTheme();
  const [subOpen, setSubOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const [hovOpt, setHovOpt] = useState(null);
  const closeTimer = useRef(null);

  useEffect(() => {
    return () => clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!subOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSubOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [subOpen]);

  const openSub = () => {
    clearTimeout(closeTimer.current);
    setSubOpen(true);
  };
  const closeSub = () => {
    closeTimer.current = setTimeout(() => setSubOpen(false), 150);
  };

  const options = [
    { value: 'auto',  label: 'Auto' },
    { value: 'dark',  label: 'Dark' },
    { value: 'light', label: 'Light' },
  ];

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => { setHov(true); openSub(); }}
      onMouseLeave={() => { setHov(false); closeSub(); }}
    >
      <button
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          width: '100%', padding: '7px 10px',
          background: subOpen ? t.surface2 : 'transparent',
          border: 'none', borderRadius: t.r.lg,
          cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
          fontSize: 13, color: (hov || subOpen) ? t.text : t.textSub,
          transition: 'color 150ms, background 150ms',
        }}
      >
        Theme
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: t.textMuted }}>
          <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {subOpen && (
        <div
          onMouseEnter={openSub}
          onMouseLeave={closeSub}
          style={{
            position: 'absolute',
            top: 0,
            right: 'calc(100% - 8px)',
            left: 'unset',
            zIndex: 300,
            background: t.surface1,
            border: `1px solid ${t.border}`,
            borderRadius: t.r.xl,
            padding: 4,
            minWidth: 110,
            boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          }}
        >
          {options.map(opt => (
            <button
              key={opt.value}
              onClick={() => { setTheme(opt.value); setSubOpen(false); }}
              onMouseEnter={() => setHovOpt(opt.value)}
              onMouseLeave={() => setHovOpt(null)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                width: '100%', padding: '7px 10px',
                background: 'transparent',
                border: 'none', borderRadius: t.r.md,
                cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
                fontSize: 13,
                color: (hovOpt === opt.value || theme === opt.value) ? t.text : t.textSub,
                fontWeight: theme === opt.value ? 600 : 400,
                transition: 'color 150ms',
              }}
            >
              {opt.label}
              {theme === opt.value && (
                <div style={{
                  width: 5, height: 5, borderRadius: '50%',
                  background: t.accent, flexShrink: 0,
                }} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenuItem({ children, onClick, danger }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', width: '100%',
        padding: '7px 10px',
        background: (hov && danger) ? 'rgba(245,101,101,0.06)' : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        fontSize: 13, color: danger ? '#f56565' : (hov ? t.text : t.textSub),
        transition: 'color 150ms, background 150ms',
      }}
    >
      {children}
    </button>
  );
}
