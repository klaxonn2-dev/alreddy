import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

export default function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('signin'); // signin | signup | forgot
  const [authMethod, setAuthMethod] = useState('password'); // password | magic
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [visible, setVisible] = useState(false);

  const raw = new URLSearchParams(location.search).get('next') || '';
  const next = /^\/[^/]/.test(raw) ? raw : '/app';

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [user, loading, navigate, next]);

  useEffect(() => {
    const id = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(id);
  }, []);

  const switchMode = (m) => { setMode(m); setError(''); setSent(''); };
  const switchMethod = (m) => { setAuthMethod(m); setError(''); setSent(''); };

  const handleGoogle = async () => {
    try {
      setBusy(true);
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + next },
      });
    } catch {
      setError('Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    setSent('');
    try {
      if (mode === 'forgot') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + '/app',
        });
        if (err) setError(err.message);
        else setSent('Check your email for a password reset link.');
        return;
      }

      if (authMethod === 'magic') {
        const { error: err } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: window.location.origin + next },
        });
        if (err) setError(err.message);
        else setSent('Magic link sent — check your email.');
        return;
      }

      if (!password) { setError('Enter your password.'); return; }

      if (mode === 'signup') {
        const { error: err } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { emailRedirectTo: window.location.origin + next },
        });
        if (err) setError(err.message);
        else setSent('Account created — check your email to confirm.');
        return;
      }

      // sign in with password
      const { error: err } = await supabase.auth.signInWithPassword({
        email: email.trim(), password,
      });
      if (err) setError(err.message);
      // success: onAuthStateChange in AuthContext updates user → useEffect above redirects
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const isForgot = mode === 'forgot';
  const showPassword = !isForgot && authMethod === 'password';

  return (
    <div style={{
      minHeight: '100dvh', display: 'flex',
      alignItems: 'center', justifyContent: 'center', fontFamily: t.font,
    }}>
      <div style={{
        width: 340, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(12px)',
        transition: 'opacity 500ms cubic-bezier(0.32,0.72,0,1), transform 500ms cubic-bezier(0.32,0.72,0,1)',
      }}>
        <LogoMark size={28} />

        <div style={{ width: '100%', height: 1, background: t.border }} />

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Sign in / Sign up toggle */}
          {!isForgot && (
            <div style={{ display: 'flex', gap: 0, background: t.surface2, borderRadius: t.r.lg, padding: 3 }}>
              {['signin', 'signup'].map(m => (
                <button key={m} onClick={() => switchMode(m)}
                  style={{
                    flex: 1, padding: '6px 0', border: 'none',
                    background: mode === m ? t.surface3 : 'transparent',
                    color: mode === m ? t.text : t.textMuted,
                    borderRadius: t.r.md,
                    fontSize: 12, fontWeight: mode === m ? 600 : 400,
                    fontFamily: t.font, cursor: 'pointer', transition: t.trans,
                  }}>
                  {m === 'signin' ? 'Sign in' : 'Sign up'}
                </button>
              ))}
            </div>
          )}

          {/* Forgot password header */}
          {isForgot && (
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: 0 }}>Reset password</p>
              <p style={{ fontSize: 12, color: t.textMuted, margin: '4px 0 0' }}>
                Enter your email to receive a reset link.
              </p>
            </div>
          )}

          {/* Google OAuth */}
          {!isForgot && <GoogleButton loading={busy} onClick={handleGoogle} />}

          {/* or divider */}
          {!isForgot && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, height: 1, background: t.border }} />
              <span style={{ fontSize: 11, color: t.textMuted }}>or</span>
              <div style={{ flex: 1, height: 1, background: t.border }} />
            </div>
          )}

          {/* Email input */}
          <AuthInput
            type="email" placeholder="Email"
            value={email} onChange={setEmail}
            onEnter={handleSubmit}
          />

          {/* Auth method toggle */}
          {!isForgot && (
            <div style={{ display: 'flex', gap: 12 }}>
              {['password', 'magic'].map(m => (
                <button key={m} onClick={() => switchMethod(m)}
                  style={{
                    background: 'none', border: 'none', padding: '0 0 1px',
                    fontSize: 11,
                    color: authMethod === m ? t.accent : t.textMuted,
                    borderBottom: `1px solid ${authMethod === m ? t.accent : 'transparent'}`,
                    fontFamily: t.font, cursor: 'pointer', transition: t.trans,
                  }}>
                  {m === 'password' ? 'Password' : 'Magic link'}
                </button>
              ))}
            </div>
          )}

          {/* Password input */}
          {showPassword && (
            <AuthInput
              type="password" placeholder="Password"
              value={password} onChange={setPassword}
              onEnter={handleSubmit}
            />
          )}

          {/* Error / success messages */}
          {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
          {sent && <p style={{ fontSize: 12, color: '#68d391', margin: 0 }}>{sent}</p>}

          {/* Submit */}
          {!sent && (
            <SubmitBtn onClick={handleSubmit} busy={busy} disabled={!email.trim()}>
              {isForgot ? 'Send reset link' :
               authMethod === 'magic' ? 'Send magic link' :
               mode === 'signup' ? 'Create account' : 'Sign in'}
            </SubmitBtn>
          )}

          {/* Forgot password link */}
          {mode === 'signin' && authMethod === 'password' && !sent && (
            <button onClick={() => switchMode('forgot')}
              style={{
                background: 'none', border: 'none', padding: 0,
                fontSize: 11, color: t.textMuted, fontFamily: t.font,
                cursor: 'pointer', textAlign: 'center', width: '100%',
              }}>
              Forgot password?
            </button>
          )}

          {/* Back from forgot */}
          {isForgot && (
            <button onClick={() => switchMode('signin')}
              style={{
                background: 'none', border: 'none', padding: 0,
                fontSize: 11, color: t.textMuted, fontFamily: t.font,
                cursor: 'pointer', textAlign: 'center', width: '100%',
              }}>
              ← Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AuthInput({ type, placeholder, value, onChange, onEnter }) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      type={type} placeholder={placeholder}
      value={value} onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        width: '100%', padding: '9px 12px',
        background: t.surface2,
        border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md,
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
        transition: t.trans,
        boxSizing: 'border-box',
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

function SubmitBtn({ children, onClick, busy, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const off = disabled || busy;
  return (
    <button onClick={onClick} disabled={off}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!off) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        width: '100%', padding: '10px 0',
        background: off ? t.surface3 : hov ? t.accentHover : t.accent,
        color: off ? t.textMuted : '#000',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: off ? 'default' : 'pointer',
        transform: pressed && !off ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}>
      {busy ? '…' : children}
    </button>
  );
}

function GoogleButton({ loading, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} disabled={loading}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', padding: '10px 16px',
        background: hov ? '#f0f0f0' : '#ffffff', color: '#111',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: loading ? 'default' : 'pointer', opacity: loading ? 0.55 : 1,
        transform: pressed ? 'scale(0.98) translateY(1px)' : 'scale(1)',
        transition: t.trans,
        boxShadow: hov ? '0 4px 16px rgba(0,0,0,0.35)' : '0 2px 8px rgba(0,0,0,0.2)',
      }}>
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
