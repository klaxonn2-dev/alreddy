// src/pages/OrgDashboard.jsx
// /app/:orgSlug — grid of project cards for this org.
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgDashboard() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgSlug || !user) return;
    setLoading(true);
    supabase
      .from('projects')
      .select('id, slug, name, description, created_at, organizations!inner(slug, name)')
      .eq('organizations.slug', orgSlug)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (data) setProjects(data);
        setLoading(false);
      });
  }, [orgSlug, user]);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8,
        }}>
          Projects
        </p>
        <h1 style={{
          fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em',
          color: t.text, margin: 0,
        }}>
          Your workspace
        </h1>
      </div>

      {loading ? (
        <ProjectSkeletonGrid />
      ) : projects.length === 0 ? (
        <div style={{ color: t.textMuted, fontSize: 14 }}>No projects yet.</div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 12,
        }}>
          {projects.map((p, i) => (
            <ProjectCard
              key={p.id}
              project={p}
              delay={i * 60}
              onClick={() => navigate(`/app/${orgSlug}/${p.slug}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectCard({ project, delay, onClick }) {
  const [hov, setHov] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setRevealed(true), delay);
    return () => clearTimeout(id);
  }, [delay]);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        textAlign: 'left', padding: '20px', minHeight: 130,
        background: hov ? t.surface2 : t.surface1,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font,
        opacity: revealed ? 1 : 0,
        transform: `translateY(${revealed ? 0 : 10}px)`,
        transition: `opacity 500ms ${t.ease}, transform 500ms ${t.ease}, background 200ms ${t.ease}`,
      }}
    >
      <h3 style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: 0 }}>
        {project.name}
      </h3>
      {project.description && (
        <p style={{ fontSize: 12, color: t.textSub, margin: '8px 0 0', lineHeight: 1.5 }}>
          {project.description}
        </p>
      )}
      <p style={{ fontSize: 11, color: t.textMuted, margin: '12px 0 0' }}>
        {new Date(project.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
      </p>
    </button>
  );
}

function ProjectSkeletonGrid() {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
      gap: 12,
    }}>
      <style>{`@keyframes shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(200%)} }`}</style>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'], padding: 20, minHeight: 130,
          display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden',
        }}>
          {['60%', '90%', '40%'].map((w, j) => (
            <div key={j} style={{
              width: w, height: j === 0 ? 15 : 12,
              borderRadius: t.r.sm, background: t.surface3,
              position: 'relative', overflow: 'hidden',
              marginTop: j === 2 ? 'auto' : 0,
            }}>
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
                animation: `shimmer 1.8s ${j * 0.15}s ease-in-out infinite`,
              }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
