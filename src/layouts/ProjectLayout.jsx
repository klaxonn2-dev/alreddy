import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { t } from '../tokens';
import { Layers, Settings } from 'lucide-react';

export default function ProjectLayout() {
  const { orgSlug, projectSlug } = useParams();
  const navigate  = useNavigate();
  const location  = useLocation();

  const onSettings  = location.pathname === `/app/${orgSlug}/${projectSlug}/settings`;
  const onTemplate  = location.pathname.includes('/templates/');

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

  if (onTemplate) {
    return (
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <main style={{ flex: 1, overflow: 'auto' }}>
          <Outlet />
        </main>
      </div>
    );
  }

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
        <SidebarItem
          label="Decks"
          icon={<Layers size={15} />}
          active={!onSettings}
          onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)}
        />
        <SidebarItem
          label="Project settings"
          icon={<Settings size={15} />}
          active={onSettings}
          onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/settings`)}
        />
      </aside>

      <main style={{ flex: 1, overflow: 'auto' }}>
        <PageTransition locationKey={location.pathname}>
          <Outlet />
        </PageTransition>
      </main>
    </div>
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

function SidebarItem({ label, icon, active, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        width: 'calc(100% - 16px)', margin: '1px 8px',
        padding: '8px 12px',
        background: active ? t.surface3 : hov ? t.surface2 : 'transparent',
        border: 'none',
        borderRadius: t.r.lg,
        color: active ? t.text : t.textSub,
        fontSize: 14,
        fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: t.trans,
      }}
    >
      {icon && <span style={{ display: 'flex', opacity: active ? 1 : 0.6 }}>{icon}</span>}
      {label}
    </button>
  );
}
