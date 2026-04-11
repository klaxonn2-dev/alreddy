import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { t } from '../tokens';

export default function OrgLayout() {
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const onMembers     = location.pathname === `/app/${orgSlug}/members`;
  const onBilling     = location.pathname === `/app/${orgSlug}/billing`;
  const onOrgSettings = location.pathname === `/app/${orgSlug}/settings`;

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
          active={!onMembers && !onBilling && !onOrgSettings}
          onClick={() => navigate(`/app/${orgSlug}`)}
        />
        <div style={{ margin: '8px 12px', height: 1, background: t.border }} />
        <SidebarItem
          label="Team"
          active={onMembers}
          onClick={() => navigate(`/app/${orgSlug}/members`)}
        />
        <SidebarItem
          label="Billing"
          active={onBilling}
          onClick={() => navigate(`/app/${orgSlug}/billing`)}
        />
        <SidebarItem
          label="Organization settings"
          active={onOrgSettings}
          onClick={() => navigate(`/app/${orgSlug}/settings`)}
        />
      </aside>

      <main style={{ flex: 1, overflow: 'auto' }}>
        <Outlet />
      </main>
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
        width: '100%', padding: indent ? '5px 12px 5px 28px' : '7px 12px',
        background: active ? t.surface2 : hov ? t.surface1 : 'transparent',
        border: 'none',
        borderLeft: `2px solid ${active ? t.accent : 'transparent'}`,
        color: active ? t.text : indent ? t.textMuted : t.textSub,
        fontSize: indent ? 12 : 13,
        fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: t.trans,
      }}
    >
      {icon && <span style={{ fontSize: 11, opacity: 0.6 }}>{icon}</span>}
      {label}
    </button>
  );
}
