import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEffect } from 'react';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function LandingPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  // Already logged in → go straight to app
  useEffect(() => {
    if (!loading && user) navigate('/app', { replace: true });
  }, [user, loading, navigate]);

  return (
    <div style={{
      minHeight: '100dvh',
      background: t.bg,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 32,
      fontFamily: t.font,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <LogoMark size={36} onClick={() => navigate('/')} />
        <p style={{ fontSize: 15, color: t.textMuted, margin: 0 }}>
          Beautiful product presentations for your team.
        </p>
      </div>

      <GetStartedButton onClick={() => navigate('/login')} />
    </div>
  );
}

function GetStartedButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '10px 28px',
        background: t.accent,
        color: t.btnPrimaryText,
        border: 'none',
        borderRadius: t.r.lg,
        fontSize: 14,
        fontWeight: 600,
        fontFamily: t.font,
        cursor: 'pointer',
      }}
    >
      Get started
    </button>
  );
}
