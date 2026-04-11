import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { t } from '../tokens';
import { Layers, Settings } from 'lucide-react';

export default function ProjectLayout() {
  const { orgSlug, projectSlug } = useParams();
  const navigate  = useNavigate();
  const location  = useLocation();

  const onSettings  = location.pathname === `/app/${orgSlug}/${projectSlug}/settings`;
  const onTemplate  = location.pathname.includes('/templates/');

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
        padding: '20px 0', overflowY: 'auto',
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
        <Outlet />
      </main>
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
        background: active ? t.surface2 : hov ? t.surface1 : 'transparent',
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
