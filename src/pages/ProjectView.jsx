// src/pages/ProjectView.jsx
// /app/:orgSlug/:projectSlug — loads project data then renders DeckList.
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import ProjectContent from '../components/ProjectContent';

export default function ProjectView() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [planLimits, setPlanLimits] = useState(null);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!loading) {
      const r1 = requestAnimationFrame(() => {
        const r2 = requestAnimationFrame(() => setRevealed(true));
        return () => cancelAnimationFrame(r2);
      });
      return () => cancelAnimationFrame(r1);
    } else {
      setRevealed(false);
    }
  }, [loading]);

  useEffect(() => {
    if (!orgSlug || !projectSlug || !user) return;
    supabase
      .from('projects')
      .select('id, slug, name, organizations!inner(slug, plan_limits)')
      .eq('organizations.slug', orgSlug)
      .eq('slug', projectSlug)
      .single()
      .then(({ data }) => {
        setProject(data ?? null);
        setPlanLimits(data?.organizations?.plan_limits ?? null);
        setLoading(false);
      });
  }, [orgSlug, projectSlug, user]);

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
          animation: 'spin 0.7s linear infinite',
        }} />
      </div>
    );
  }

  if (!project) {
    return (
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: t.textMuted, fontSize: 14, fontFamily: t.font,
      }}>
        Project not found.
      </div>
    );
  }

  return (
    <div style={{
      opacity: revealed ? 1 : 0,
      transform: revealed ? 'translateY(0)' : 'translateY(6px)',
      transition: revealed ? 'opacity 280ms cubic-bezier(0.23,1,0.32,1), transform 280ms cubic-bezier(0.23,1,0.32,1)' : 'none',
    }}>
      <ProjectContent
        projectId={project.id}
        projectName={project.name}
        orgSlug={orgSlug}
        projectSlug={projectSlug}
        planLimits={planLimits}
      />
    </div>
  );
}
