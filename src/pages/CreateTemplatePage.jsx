import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function CreateTemplatePage() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orgSlug || !projectSlug || !user) return;

    let cancelled = false;

    async function create() {
      const { data: project } = await supabase
        .from('projects')
        .select('id, organizations!inner(slug)')
        .eq('organizations.slug', orgSlug)
        .eq('slug', projectSlug)
        .single();

      if (!project || cancelled) return;

      const slug = `untitled-${Date.now()}`;

      const { error: err } = await supabase
        .from('templates')
        .insert({
          project_id: project.id,
          name: 'Untitled template',
          slug,
          accent: 'violet',
          created_by: user.id,
        });

      if (cancelled) return;
      if (err) { setError(err.message); return; }

      navigate(`/app/${orgSlug}/${projectSlug}/templates/${slug}`, { replace: true });
    }

    create();
    return () => { cancelled = true; };
  }, [orgSlug, projectSlug, user]);

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', fontFamily: t.font, color: t.textMuted, fontSize: 13,
    }}>
      {error
        ? <span style={{ color: '#f56565' }}>{error}</span>
        : 'Creating template…'
      }
    </div>
  );
}
