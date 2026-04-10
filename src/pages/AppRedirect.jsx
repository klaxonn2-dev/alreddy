import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function AppRedirect() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const [noOrg, setNoOrg] = useState(false);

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
          console.error('Failed to fetch org:', error);
          setNoOrg(true);
        } else if (data?.organizations?.slug) {
          navigate(`/app/${data.organizations.slug}`, { replace: true });
        } else {
          setNoOrg(true);
        }
      });

    return () => { isMounted = false; };
  }, [user, navigate]);

  if (noOrg) {
    return (
      <div style={{
        minHeight: '100dvh', background: t.bg, display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        fontFamily: t.font, color: t.textMuted, fontSize: 14,
      }}>
        No workspace found. Contact your admin for an invite.
      </div>
    );
  }

  // Loading spinner while querying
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
