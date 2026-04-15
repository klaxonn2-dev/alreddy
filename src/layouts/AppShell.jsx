import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Lightning } from '@phosphor-icons/react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';
import UserMenu from '../components/UserMenu';
import SkillsManagerPanel from '../components/SkillsManagerPanel';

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
  const [showSkills, setShowSkills] = useState(false);

  // Crossfade when switching between org-level and project-level layouts
  const sidebarType = projectSlug ? 'project' : 'org';
  const prevSidebarTypeRef = useRef(sidebarType);
  const [layoutVisible, setLayoutVisible] = useState(true);

  useLayoutEffect(() => {
    if (prevSidebarTypeRef.current === sidebarType) return;
    prevSidebarTypeRef.current = sidebarType;
    setLayoutVisible(false);
    const id = requestAnimationFrame(() => setLayoutVisible(true));
    return () => cancelAnimationFrame(id);
  }, [sidebarType]);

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
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px',
        height: 52,
        background: t.bg,
        borderBottom: `1px solid ${t.border}`,
        flexShrink: 0,
      }}>
        {/* Left: logo + breadcrumbs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <LogoMark size={22} onClick={() => navigate('/app')} />

          <BreadcrumbSlot show={!!org}>
            <span style={{ fontSize: 13, color: t.border }}>/</span>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 4 }}>
              <BreadcrumbBtn onClick={() => navigate(`/app/${orgSlug}`)}>
                {org?.logo_url && (
                  <div style={{ width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
                    <img src={org.logo_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                )}
                {org?.name}
                <span style={{
                  fontSize: 10, fontWeight: 500, color: t.textMuted,
                  textTransform: 'uppercase', letterSpacing: '0.03em',
                  border: `1px solid ${t.border}`, borderRadius: 4, padding: '1px 4px',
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
          </BreadcrumbSlot>

          <BreadcrumbSlot show={!!projectName}>
            <span style={{ fontSize: 13, color: t.border }}>/</span>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 4 }}>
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
          </BreadcrumbSlot>
        </div>

        {/* Right: skills + avatar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <SkillsBtn active={showSkills} onClick={() => setShowSkills(v => !v)} />
          <UserMenu user={user} initial={initial} onSignOut={handleSignOut} />
        </div>
      </header>
      {showSkills && <SkillsManagerPanel onClose={() => setShowSkills(false)} />}

      {/* Page content */}
      <div style={{
        flex: 1, display: 'flex', overflow: 'hidden',
        opacity: layoutVisible ? 1 : 0,
        transition: layoutVisible ? 'opacity 200ms cubic-bezier(0.23,1,0.32,1)' : 'none',
      }}>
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
        <path d="M2.5 4.5L6 7.5L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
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
        background: hov ? t.surface2 : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        transition: 'color 150ms, background 150ms',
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
        fontWeight: isActive ? 600 : 500,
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

function SkillsBtn({ active, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      title="Skills"
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 32, height: 32, borderRadius: t.r.lg,
        background: active ? t.accentDim : hov ? t.surface2 : 'transparent',
        border: active ? `1px solid ${t.accent}40` : '1px solid transparent',
        cursor: 'pointer', padding: 0, flexShrink: 0,
        transition: 'background 150ms, border-color 150ms',
      }}
    >
      <Lightning
        size={17}
        weight="bold"
        color={active ? t.accent : hov ? t.textSub : t.textMuted}
        style={{ transition: 'color 150ms' }}
      />
    </button>
  );
}

function BreadcrumbSlot({ show, children }) {
  const [mounted,  setMounted]  = useState(show);
  const [exiting,  setExiting]  = useState(false);

  useEffect(() => {
    if (show) {
      setMounted(true);
      setExiting(false);
    } else if (mounted) {
      setExiting(true);
      const id = setTimeout(() => { setMounted(false); setExiting(false); }, 180);
      return () => clearTimeout(id);
    }
  }, [show]);

  if (!mounted) return null;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      animation: exiting
        ? 'breadcrumbOut 180ms cubic-bezier(0.23,1,0.32,1) forwards'
        : 'breadcrumbIn 200ms cubic-bezier(0.23,1,0.32,1) both',
    }}>
      {children}
    </div>
  );
}

