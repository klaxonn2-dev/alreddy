import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import DeckList from './components/DeckList';
import ViewerPage from './components/ViewerPage';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = loading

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
    return <div style={{ padding: 40, color: '#555' }}>Loading…</div>;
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
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: 24,
    }}>
      <img src="/logo.png" alt="Hily" style={{ height: 48 }} />
      <button
        onClick={handleSignIn}
        disabled={loading}
        style={{
          padding: '12px 28px', background: '#fff', color: '#111',
          border: 'none', borderRadius: 8, fontSize: 15,
          cursor: loading ? 'default' : 'pointer',
          opacity: loading ? 0.7 : 1,
        }}
      >
        {loading ? 'Redirecting…' : 'Sign in with Google'}
      </button>
    </div>
  );
}
