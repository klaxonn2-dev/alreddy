import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function AppRedirect() {
  const { user } = useAuth();
  const navigate  = useNavigate();

  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    supabase
      .from('org_members')
      .select('org_id, organizations(slug)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          console.error('AppRedirect: failed to fetch org membership', error);
          return;
        }
        if (data?.organizations?.slug) {
          navigate(`/app/${data.organizations.slug}`, { replace: true });
        } else {
          navigate('/app/new', { replace: true });
        }
      });

    return () => { isMounted = false; };
  }, [user, navigate]);

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
        animation: 'spin 0.7s linear infinite',
      }} />
    </div>
  );
}
