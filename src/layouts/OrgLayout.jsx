import { Outlet, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { t } from '../tokens';
import { FolderKanban, Users, CreditCard, Building2 } from 'lucide-react';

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
        width: 240, flexShrink: 0,
        background: t.bg, borderRight: `1px solid ${t.border}`,
        display: 'flex', flexDirection: 'column',
        padding: '20px 0', overflowY: 'auto',
      }}>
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
          icon={<Building2 size={15} />}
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
        width: 'calc(100% - 16px)', margin: '1px 8px',
        padding: indent ? '6px 10px 6px 24px' : '8px 12px',
        background: active ? t.surface2 : hov ? t.surface1 : 'transparent',
        border: 'none',
        borderLeft: '2px solid transparent',
        borderRadius: t.r.lg,
        color: active ? t.text : indent ? t.textMuted : t.textSub,
        fontSize: indent ? 12 : 14,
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
