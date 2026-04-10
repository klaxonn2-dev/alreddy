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
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          border: `1.5px solid ${t.border}`,
          borderTopColor: t.accent,
          animation: 'spin 0.7s linear infinite',
        }} />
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
    const id = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(id);
  }, []);

  const handleSignIn = async () => {
    setLoading(true);
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { hd: 'appflame.com' } },
    });
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: t.font,
    }}>
      <div style={{
        width: 340,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 28,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(12px)',
        transition: 'opacity 500ms cubic-bezier(0.32,0.72,0,1), transform 500ms cubic-bezier(0.32,0.72,0,1)',
      }}>
        {/* Logo + label */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <img src="/logo.png" alt="Hily" style={{ height: 32 }} />
          <span style={{ fontSize: 11, color: t.textMuted, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}>
            Presentations
          </span>
        </div>

        <div style={{ width: '100%', height: 1, background: t.border }} />

        {/* Sign-in */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SignInButton loading={loading} onClick={handleSignIn} />
          <p style={{ fontSize: 11, color: t.textMuted, textAlign: 'center', lineHeight: 1.5 }}>
            Restricted to @appflame.com accounts
          </p>
        </div>
      </div>
    </div>
  );
}

function SignInButton({ loading, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={loading}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', padding: '10px 16px',
        background: hov ? '#f0f0f0' : '#ffffff',
        color: '#111',
        border: 'none',
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: loading ? 'default' : 'pointer',
        opacity: loading ? 0.55 : 1,
        transform: pressed ? 'scale(0.98) translateY(1px)' : 'scale(1)',
        transition: t.trans,
        boxShadow: hov ? '0 4px 16px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.2)',
      }}
    >
      {!loading && (
        <svg width="15" height="15" viewBox="0 0 24 24">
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
