import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgLayout() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    if (!orgSlug || !user) return;
    supabase
      .from('projects')
      .select('id, slug, name, organizations!inner(slug)')
      .eq('organizations.slug', orgSlug)
      .order('created_at', { ascending: true })
      .then(({ data }) => { if (data) setProjects(data); });
  }, [orgSlug, user]);

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Sidebar */}
      <aside style={{
        width: 220,
        flexShrink: 0,
        background: t.bg,
        borderRight: `1px solid ${t.border}`,
        display: 'flex',
        flexDirection: 'column',
        padding: '16px 0',
        overflowY: 'auto',
      }}>
        <div style={{
          padding: '0 12px 8px',
          fontSize: 10, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.08em',
        }}>
          Projects
        </div>

        {projects.map(p => (
          <SidebarItem
            key={p.id}
            label={p.name}
            active={p.slug === projectSlug}
            onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
          />
        ))}
      </aside>

      {/* Main */}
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
        fontSize: 13, fontWeight: active ? 600 : 400,
        fontFamily: t.font, cursor: 'pointer', textAlign: 'left',
        transition: t.trans,
      }}
    >
      {label}
    </button>
  );
}
