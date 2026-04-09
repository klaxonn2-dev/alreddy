import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { t } from './tokens';
import DeckList from './components/DeckList';
import ViewerPage from './components/ViewerPage';

export default function App() {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (user === undefined) {
    return (
      <div style={{
        minHeight: '100dvh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', fontFamily: t.font,
      }}>
        <div style={{
          width: 20, height: 20, borderRadius: '50%',
          border: `2px solid ${t.border}`,
          borderTopColor: t.accent,
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!user || !user.email?.endsWith('@appflame.com')) {
    return <AuthGate />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DeckList user={user} />} />
        <Route path="/viewer/:slug" element={<ViewerPage user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 60);
    return () => clearTimeout(t);
  }, []);

  const handleSignIn = async () => {
    setLoading(true);
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { hd: 'appflame.com' },
      },
    });
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: t.font,
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Ambient glow */}
      <div style={{
        position: 'absolute',
        width: 600,
        height: 600,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(155,143,255,0.07) 0%, transparent 70%)',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        pointerEvents: 'none',
      }} />

      {/* Card — double-bezel */}
      <div style={{
        background: 'rgba(255,255,255,0.03)',
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        padding: 3,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'opacity 600ms cubic-bezier(0.32,0.72,0,1), transform 600ms cubic-bezier(0.32,0.72,0,1)',
      }}>
        <div style={{
          background: t.surface1,
          borderRadius: 'calc(28px - 3px)',
          padding: '48px 52px',
          width: 380,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 32,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
        }}>
          {/* Logo */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <img src="/logo.png" alt="Hily" style={{ height: 36, width: 'auto' }} />
            <p style={{
              fontSize: 13,
              color: t.textMuted,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              fontWeight: 500,
            }}>
              Presentations
            </p>
          </div>

          {/* Divider */}
          <div style={{ width: '100%', height: 1, background: t.border }} />

          {/* Sign in */}
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <SignInButton loading={loading} onClick={handleSignIn} />
            <p style={{
              textAlign: 'center',
              fontSize: 12,
              color: t.textMuted,
              lineHeight: 1.5,
            }}>
              Access restricted to @appflame.com accounts
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SignInButton({ loading, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <button
      onClick={onClick}
      disabled={loading}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        width: '100%',
        padding: '11px 20px',
        background: hovered ? 'rgba(255,255,255,0.97)' : '#fff',
        color: '#111',
        border: 'none',
        borderRadius: t.r.md,
        fontSize: 14,
        fontWeight: 500,
        fontFamily: t.font,
        cursor: loading ? 'default' : 'pointer',
        opacity: loading ? 0.6 : 1,
        transform: pressed ? 'scale(0.98) translateY(1px)' : 'scale(1)',
        transition: t.trans,
        boxShadow: hovered && !loading
          ? '0 8px 24px rgba(0,0,0,0.3)'
          : '0 2px 8px rgba(0,0,0,0.2)',
      }}
    >
      {!loading && (
        <svg width="16" height="16" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
      )}
      {loading ? 'Redirecting…' : 'Sign in with Google'}
    </button>
  );
}
