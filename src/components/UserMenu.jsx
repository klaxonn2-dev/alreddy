import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { t } from '../tokens';
import Button from './Button';
import { supabase } from '../lib/supabase';
import Avatar from './Avatar';

function isAdmin(user) {
  return user?.email === import.meta.env.VITE_ADMIN_EMAIL;
}

export default function UserMenu({ user, initial, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) {
      const id = requestAnimationFrame(() => setMounted(true));
      return () => cancelAnimationFrame(id);
    } else {
      setMounted(false);
    }
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(prev => !prev)}
        onPointerDown={e => e.stopPropagation()}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: 'none', border: 'none', padding: '2px 0',
          cursor: 'pointer', flexShrink: 0,
        }}
      >
        <svg
          width="10" height="10" viewBox="0 0 10 10" fill="none"
          style={{
            color: hov ? t.textSub : t.textMuted,
            transition: 'color 150ms, transform 150ms cubic-bezier(0.23,1,0.32,1)',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            flexShrink: 0,
          }}
        >
          <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <div style={{
          width: 22, height: 22, borderRadius: '50%',
          background: user?.user_metadata?.avatar_url ? 'transparent' : t.surface3,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 10, fontWeight: 700, color: t.textMuted, fontFamily: t.font,
          overflow: 'hidden', flexShrink: 0,
        }}>
          {user?.user_metadata?.avatar_url
            ? <img src={user.user_metadata.avatar_url} alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
            : initial}
        </div>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0,
          zIndex: 200,
          background: t.surface1,
          border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'],
          padding: 6,
          minWidth: 160,
          boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          opacity: mounted ? 1 : 0,
          transform: mounted ? 'scale(1)' : 'scale(0.95)',
          transformOrigin: 'top right',
          transition: 'opacity 180ms cubic-bezier(0.23,1,0.32,1), transform 180ms cubic-bezier(0.23,1,0.32,1)',
          fontFamily: t.font,
        }}>
          {user?.email && (
            <p style={{
              fontSize: 11, color: t.textMuted,
              margin: '4px 10px 6px', paddingBottom: 6,
              borderBottom: `1px solid ${t.border}`,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>{user.email}</p>
          )}
          <ThemeMenuItem />
          {isAdmin(user) && <DevMenuItem onClose={() => setOpen(false)} />}
          <UserMenuItem onClick={() => { setOpen(false); setShowProfile(true); }}>
            Profile settings
          </UserMenuItem>
          <UserMenuItem onClick={() => { setOpen(false); setConfirmingSignOut(true); }} danger>
            Sign out
          </UserMenuItem>
        </div>
      )}

      {confirmingSignOut && (
        <SignOutConfirm
          onConfirm={onSignOut}
          onClose={() => setConfirmingSignOut(false)}
        />
      )}

      {showProfile && (
        <ProfileSettingsModal user={user} onClose={() => setShowProfile(false)} />
      )}
    </div>
  );
}

function SignOutConfirm({ onConfirm, onClose }) {
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: t.font,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: t.surface1,
          border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'],
          padding: '24px 28px',
          width: 320,
          boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
        }}
      >
        <p style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: '0 0 8px' }}>Sign out?</p>
        <p style={{ fontSize: 13, color: t.textMuted, margin: '0 0 20px', lineHeight: 1.5 }}>
          You'll need to sign in again to access your organizations.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm}>Sign out</Button>
        </div>
      </div>
    </div>
  );
}


function ThemeMenuItem() {
  const { theme, setTheme } = useTheme();
  const [subOpen, setSubOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const [hovOpt, setHovOpt] = useState(null);

  useEffect(() => {
    if (!subOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSubOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [subOpen]);

  const openSub  = () => setSubOpen(true);
  const closeSub = () => setSubOpen(false);

  const options = [
    { value: 'auto',  label: 'System' },
    { value: 'dark',  label: 'Dark' },
    { value: 'light', label: 'Light' },
  ];

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => { setHov(true); openSub(); }}
      onMouseLeave={() => { setHov(false); closeSub(); }}
    >
      <button
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          width: '100%', padding: '7px 10px',
          background: subOpen ? t.surface2 : 'transparent',
          border: 'none', borderRadius: t.r.lg,
          cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
          fontSize: 13, fontWeight: 500, color: (hov || subOpen) ? t.text : t.textSub,
          transition: 'color 150ms, background 150ms',
        }}
      >
        Theme
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: t.textMuted }}>
          <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {subOpen && (
        <div
          onMouseEnter={openSub}
          onMouseLeave={closeSub}
          style={{
            position: 'absolute',
            top: 0,
            right: 'calc(100% - 8px)',
            left: 'unset',
            zIndex: 300,
            background: t.surface1,
            border: `1px solid ${t.border}`,
            borderRadius: t.r.xl,
            padding: 4,
            minWidth: 110,
            boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          }}
        >
          {options.map(opt => (
            <button
              key={opt.value}
              onClick={() => { setTheme(opt.value); setSubOpen(false); }}
              onMouseEnter={() => setHovOpt(opt.value)}
              onMouseLeave={() => setHovOpt(null)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                width: '100%', padding: '7px 10px',
                background: hovOpt === opt.value ? t.surface2 : 'transparent',
                border: 'none', borderRadius: t.r.md,
                cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
                fontSize: 13,
                color: (hovOpt === opt.value || theme === opt.value) ? t.text : t.textSub,
                fontWeight: theme === opt.value ? 600 : 500,
                transition: 'color 150ms, background 150ms',
              }}
            >
              {opt.label}
              {theme === opt.value && (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 6L4.5 8.5L10 3" stroke={t.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DevMenuItem({ onClose }) {
  const [subOpen, setSubOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const [hovItem, setHovItem] = useState(null);
  const [schemeHov, setSchemeHov] = useState(false);
  const [schemeOpen, setSchemeOpen] = useState(false);
  const [hovScheme, setHovScheme] = useState(null);
  const navigate = useNavigate();
  const { scheme, setScheme } = useTheme();

  const openSub  = () => setSubOpen(true);
  const closeSub = () => { setSubOpen(false); setSchemeOpen(false); };

  const navItems = [
    { label: 'Design system',  path: '/app/dev/design-system' },
    { label: 'Service skills', path: '/app/dev/service-skills' },
  ];

  const schemeOptions = [
    { value: 'color',   label: 'Vivid',   dot: '#f06840' },
    { value: 'neutral', label: 'Neutral', dot: t.text },
  ];

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => { setHov(true); openSub(); }}
      onMouseLeave={() => { setHov(false); closeSub(); }}
    >
      <button style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        width: '100%', padding: '7px 10px',
        background: subOpen ? t.surface2 : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        fontSize: 13, fontWeight: 500,
        color: (hov || subOpen) ? t.text : t.textSub,
        transition: 'color 150ms, background 150ms',
      }}>
        Development
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: t.textMuted }}>
          <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {subOpen && (
        <div
          onMouseEnter={openSub}
          onMouseLeave={closeSub}
          style={{
            position: 'absolute', top: 0, right: 'calc(100% - 8px)',
            zIndex: 300,
            background: t.surface1, border: `1px solid ${t.border}`,
            borderRadius: t.r.xl, padding: 4,
            minWidth: 160,
            boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          }}
        >
          {navItems.map(item => (
            <button
              key={item.path}
              onClick={() => { navigate(item.path); onClose(); }}
              onMouseEnter={() => { setHovItem(item.path); setSchemeOpen(false); }}
              onMouseLeave={() => setHovItem(null)}
              style={{
                display: 'block', width: '100%', padding: '7px 10px',
                background: hovItem === item.path ? t.surface2 : 'transparent',
                border: 'none', borderRadius: t.r.md,
                cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
                fontSize: 13, fontWeight: 500,
                color: hovItem === item.path ? t.text : t.textSub,
                transition: 'color 150ms, background 150ms',
              }}
            >
              {item.label}
            </button>
          ))}

          {/* Color scheme — third level */}
          <div
            style={{ position: 'relative' }}
            onMouseEnter={() => { setSchemeHov(true); setSchemeOpen(true); setHovItem(null); }}
            onMouseLeave={() => { setSchemeHov(false); setSchemeOpen(false); }}
          >
            <button style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              width: '100%', padding: '7px 10px',
              background: schemeOpen ? t.surface2 : 'transparent',
              border: 'none', borderRadius: t.r.md,
              cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
              fontSize: 13, fontWeight: 500,
              color: (schemeHov || schemeOpen) ? t.text : t.textSub,
              transition: 'color 150ms, background 150ms',
            }}>
              Color scheme
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: t.textMuted }}>
                <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            {schemeOpen && (
              <div
                onMouseEnter={() => setSchemeOpen(true)}
                onMouseLeave={() => setSchemeOpen(false)}
                style={{
                  position: 'absolute', top: 0, right: 'calc(100% - 8px)',
                  zIndex: 400,
                  background: t.surface1, border: `1px solid ${t.border}`,
                  borderRadius: t.r.xl, padding: 4,
                  minWidth: 120,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
                }}
              >
                {schemeOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => { setScheme(opt.value); setSchemeOpen(false); }}
                    onMouseEnter={() => setHovScheme(opt.value)}
                    onMouseLeave={() => setHovScheme(null)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      width: '100%', padding: '7px 10px',
                      background: hovScheme === opt.value ? t.surface2 : 'transparent',
                      border: 'none', borderRadius: t.r.md,
                      cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
                      fontSize: 13,
                      color: (hovScheme === opt.value || scheme === opt.value) ? t.text : t.textSub,
                      fontWeight: scheme === opt.value ? 600 : 500,
                      transition: 'color 150ms, background 150ms',
                    }}
                  >
                    <span style={{
                      width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
                      background: opt.dot,
                    }} />
                    {opt.label}
                    {scheme === opt.value && (
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ marginLeft: 'auto' }}>
                        <path d="M2 6L4.5 8.5L10 3" stroke={t.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileSettingsModal({ user, onClose }) {
  const [uploading, setUploading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(user?.user_metadata?.avatar_url || null);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const name = user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';

  async function handleFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      await supabase.auth.updateUser({ data: { avatar_url: data.publicUrl } });
      setAvatarUrl(data.publicUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: t.font,
      }}
    >
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: t.surface1,
          border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'],
          padding: '24px 28px',
          width: 360,
          boxShadow: '0 16px 48px rgba(0,0,0,0.4)',
        }}
      >
        {/* Header */}
        <p style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: '0 0 24px' }}>Profile settings</p>

        {/* Avatar */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginBottom: 24 }}>
          <div style={{ position: 'relative', cursor: 'pointer' }} onClick={() => !uploading && fileRef.current?.click()}>
            <Avatar src={avatarUrl} name={name} size="xl" />
            {uploading && (
              <div style={{
                position: 'absolute', inset: 0,
                borderRadius: '50%',
                background: 'rgba(0,0,0,0.45)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <div style={{
                  width: 18, height: 18, borderRadius: '50%',
                  border: `2px solid rgba(255,255,255,0.3)`,
                  borderTopColor: '#fff',
                  animation: 'spin 0.7s linear infinite',
                }} />
              </div>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            style={{
              fontSize: 12, fontWeight: 500, color: t.accent,
              background: 'none', border: 'none',
              cursor: uploading ? 'not-allowed' : 'pointer',
              fontFamily: t.font, padding: 0,
              opacity: uploading ? 0.5 : 1,
            }}
          >
            {uploading ? 'Uploading…' : 'Change avatar'}
          </button>
          {error && (
            <p style={{ fontSize: 12, color: '#f56565', margin: 0, textAlign: 'center' }}>{error}</p>
          )}
        </div>

        {/* Email */}
        <div style={{ marginBottom: 24 }}>
          <label style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.08em',
            display: 'block', marginBottom: 6,
          }}>
            Email
          </label>
          <div style={{
            padding: '9px 12px',
            background: t.surface2,
            border: `1px solid ${t.border}`,
            borderRadius: t.r.lg,
            fontSize: 13, color: t.textSub, fontFamily: t.font,
          }}>
            {user?.email}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

function UserMenuItem({ children, onClick, danger }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', width: '100%',
        padding: '7px 10px',
        background: hov ? (danger ? 'rgba(245,101,101,0.08)' : t.surface2) : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        fontSize: 13, fontWeight: 500, color: danger ? '#f56565' : (hov ? t.text : t.textSub),
        transition: 'color 150ms, background 150ms',
      }}
    >
      {children}
    </button>
  );
}
