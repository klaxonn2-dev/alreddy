import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';
import LogoMark from '../components/LogoMark';

// step: 'buttons' | 'email' | 'sent' | 'forgot'
export default function AuthPage() {
  const { user, loading } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const [step, setStep]     = useState('buttons');
  const [email, setEmail]   = useState('');
  const [busy,  setBusy]    = useState(false);
  const [error, setError]   = useState('');
  const [isNew, setIsNew]   = useState(null); // null | true | false
  const [visible, setVisible] = useState(false);

  const raw  = new URLSearchParams(location.search).get('next') || '';
  const next = /^\/[^/]/.test(raw) ? raw : '/app';

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [user, loading, navigate, next]);

  useEffect(() => {
    const id = setTimeout(() => setVisible(true), 50);
    return () => clearTimeout(id);
  }, []);

  const reset = () => { setStep('buttons'); setEmail(''); setError(''); setIsNew(null); };

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    try {
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + next },
      });
    } catch {
      setError('Google sign-in failed.');
      setBusy(false);
    }
  };

  const handleEmailContinue = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    try {
      // Try without creating — if user exists this succeeds and sends the link
      const { error: err1 } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + next },
      });

      if (!err1) {
        // Existing user — link sent
        setIsNew(false);
        setStep('sent');
        return;
      }

      // User not found → create and send
      const { error: err2 } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + next },
      });

      if (err2) { setError(err2.message); return; }

      setIsNew(true);
      setStep('sent');
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + '/app',
      });
      if (err) setError(err.message);
      else setStep('sent');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: '100dvh', display: 'flex',
      alignItems: 'center', justifyContent: 'center', fontFamily: t.font,
    }}>
      <div style={{
        width: 340,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        padding: '36px 32px 32px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(12px)',
        transition: 'opacity 500ms cubic-bezier(0.32,0.72,0,1), transform 500ms cubic-bezier(0.32,0.72,0,1)',
      }}>
        <LogoMark size={28} onClick={() => navigate('/')} />
        <div style={{ width: '100%', height: 1, background: t.border }} />

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* ── Buttons step ── */}
          {step === 'buttons' && (
            <>
              <GoogleButton loading={busy} onClick={handleGoogle} />
              <Divider />
              <EmailButton onClick={() => setStep('email')} />
            </>
          )}

          {/* ── Email step ── */}
          {step === 'email' && (
            <>
              <AuthInput
                type="email"
                placeholder="Email"
                value={email}
                onChange={setEmail}
                onEnter={handleEmailContinue}
                autoFocus
              />
              {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
              <SubmitBtn onClick={handleEmailContinue} busy={busy} disabled={!email.trim()}>
                Continue
              </SubmitBtn>
              <BackLink onClick={reset} />
              <button
                onClick={() => { setError(''); setStep('forgot'); }}
                style={{
                  background: 'none', border: 'none', padding: 0,
                  fontSize: 11, color: t.textMuted, fontFamily: t.font,
                  cursor: 'pointer', textAlign: 'center',
                }}
              >
                Forgot password?
              </button>
            </>
          )}

          {/* ── Forgot step ── */}
          {step === 'forgot' && (
            <>
              <div>
                <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: 0 }}>Reset password</p>
                <p style={{ fontSize: 12, color: t.textMuted, margin: '4px 0 0' }}>
                  Enter your email to receive a reset link.
                </p>
              </div>
              <AuthInput
                type="email"
                placeholder="Email"
                value={email}
                onChange={setEmail}
                onEnter={handleForgot}
                autoFocus
              />
              {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}
              <SubmitBtn onClick={handleForgot} busy={busy} disabled={!email.trim()}>
                Send reset link
              </SubmitBtn>
              <BackLink onClick={() => { setError(''); setStep('email'); }} label="← Back" />
            </>
          )}

          {/* ── Sent step ── */}
          {step === 'sent' && (
            <>
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ fontSize: 22 }}>✉️</p>
                <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: 0 }}>
                  {isNew === true ? 'Welcome!' : isNew === false ? 'Welcome back!' : 'Check your email'}
                </p>
                <p style={{ fontSize: 12, color: t.textMuted, margin: 0, lineHeight: 1.5 }}>
                  We sent a sign-in link to<br />
                  <span style={{ color: t.textSub }}>{email}</span>
                </p>
              </div>
              <BackLink onClick={reset} label="Use a different email" />
            </>
          )}

        </div>
      </div>
    </div>
  );
}

/* ── Sub-components ─────────────────────────────────────────── */

function Divider() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 1, background: t.border }} />
      <span style={{ fontSize: 11, color: t.textMuted }}>or</span>
      <div style={{ flex: 1, height: 1, background: t.border }} />
    </div>
  );
}

function EmailButton({ onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', padding: '10px 16px',
        background: hov ? t.surface3 : t.surface2,
        color: t.textSub,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.98) translateY(1px)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="4" width="20" height="16" rx="2"/>
        <path d="M2 8l10 6 10-6"/>
      </svg>
      Continue with email
    </button>
  );
}

function BackLink({ onClick, label = '← Back' }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: 'none', border: 'none', padding: 0,
        fontSize: 11, color: t.textMuted, fontFamily: t.font,
        cursor: 'pointer', textAlign: 'center', width: '100%',
      }}
    >
      {label}
    </button>
  );
}

function AuthInput({ type, placeholder, value, onChange, onEnter, autoFocus }) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      type={type}
      placeholder={placeholder}
      value={value}
      autoFocus={autoFocus}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      style={{
        width: '100%', padding: '9px 12px',
        background: t.surface2,
        border: `1px solid ${focused ? t.accent : t.border}`,
        borderRadius: t.r.md,
        fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none',
        transition: t.trans, boxSizing: 'border-box',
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
    <button
      onClick={onClick}
      disabled={off}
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
      }}
    >
      {busy ? '…' : children}
    </button>
  );
}

function GoogleButton({ loading, onClick }) {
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
        background: hov ? '#f0f0f0' : '#ffffff', color: '#111',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: loading ? 'default' : 'pointer', opacity: loading ? 0.55 : 1,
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
      {loading ? 'Redirecting…' : 'Continue with Google'}
    </button>
  );
}
