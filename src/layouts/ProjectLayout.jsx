import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { t } from '../tokens';

export default function ProjectLayout() {
  const { orgSlug, projectSlug } = useParams();
  const navigate  = useNavigate();
  const location  = useLocation();

  const onSettings = location.pathname === `/app/${orgSlug}/${projectSlug}/settings`;

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <aside style={{
        width: 220, flexShrink: 0,
        background: t.bg, borderRight: `1px solid ${t.border}`,
        display: 'flex', flexDirection: 'column',
        padding: '16px 0', overflowY: 'auto',
      }}>
        <SidebarItem
          label="Projects"
          active={!onSettings}
          onClick={() => navigate(`/app/${orgSlug}/${projectSlug}`)}
        />
        <div style={{ margin: '8px 12px', height: 1, background: t.border }} />
        <SidebarItem
          label="Project settings"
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

function SidebarItem({ label, active, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center',
        width: '100%', padding: '7px 12px',
        background: active ? t.surface2 : hov ? t.surface1 : 'transparent',
        border: 'none',
        borderLeft: `2px solid ${active ? t.accent : 'transparent'}`,
        color: active ? t.text : t.textSub,
        fontSize: 13,
        fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: t.trans,
      }}
    >
      {label}
    </button>
  );
}
