import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t, accentColors, accentBg } from '../tokens';

const ACCENTS = ['coral', 'lime', 'blue', 'violet', 'pink'];

function toSlug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export default function CreateTemplatePage() {
  const { orgSlug, projectSlug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [name, setName]       = useState('');
  const [accent, setAccent]   = useState('coral');
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState('');
  const [nameFocused, setNameFocused] = useState(false);

  useEffect(() => {
    if (!orgSlug || !projectSlug) return;
    supabase
      .from('projects')
      .select('id, name, organizations!inner(slug)')
      .eq('organizations.slug', orgSlug)
      .eq('slug', projectSlug)
      .single()
      .then(({ data }) => setProject(data ?? null));
  }, [orgSlug, projectSlug]);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy || !project || !user) return;
    const slug = toSlug(trimmed);
    if (!slug) return;

    setBusy(true);
    setError('');

    const { error: err } = await supabase
      .from('templates')
      .insert({
        project_id: project.id,
        name: trimmed,
        slug,
        accent,
        created_by: user.id,
      });

    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }

    navigate(`/app/${orgSlug}/${projectSlug}/templates/${slug}`);
  };

  return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '48px 24px', fontFamily: t.font,
    }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <BackBtn onClick={() => navigate(-1)} />

        <div style={{ marginBottom: 32, marginTop: 4 }}>
          <h1 style={{
            fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em',
            color: t.text, margin: 0,
          }}>
            Create template
          </h1>
          {project && (
            <p style={{ fontSize: 13, color: t.textMuted, margin: '5px 0 0' }}>
              in {project.name}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Name input */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Template name</span>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Brand 2026, Dark theme, Minimal…"
              disabled={busy}
              autoFocus
              onFocus={() => setNameFocused(true)}
              onBlur={() => setNameFocused(false)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
              style={{
                background: t.surface1,
                border: `1px solid ${nameFocused ? accentColors[accent] : t.border}`,
                borderRadius: t.r.lg, padding: '10px 14px',
                fontSize: 14, color: t.text, fontFamily: t.font,
                outline: 'none', opacity: busy ? 0.55 : 1,
                transition: 'border-color 150ms cubic-bezier(0.32,0.72,0,1)',
              }}
            />
            {name && (
              <span style={{ fontSize: 11, color: t.textMuted }}>slug: {toSlug(name)}</span>
            )}
          </label>

          {/* Accent picker */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>Accent color</span>
            <div style={{ display: 'flex', gap: 8 }}>
              {ACCENTS.map(a => (
                <AccentSwatch
                  key={a}
                  name={a}
                  active={accent === a}
                  disabled={busy}
                  onClick={() => setAccent(a)}
                />
              ))}
            </div>
          </div>

          {/* AI notice */}
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 10,
            padding: '10px 14px',
            background: 'rgba(255,193,64,0.07)',
            border: '1px solid rgba(255,193,64,0.18)',
            borderRadius: t.r.lg,
          }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ marginTop: 1, flexShrink: 0 }}>
              <circle cx="7" cy="7" r="6" stroke="#ffc140" strokeWidth="1.3"/>
              <path d="M7 4.5v3M7 9.5v.5" stroke="#ffc140" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
            <span style={{ fontSize: 12, color: '#ffc140', lineHeight: 1.55 }}>
              AI template generation requires{' '}
              <code style={{ fontFamily: 'monospace', background: 'rgba(255,193,64,0.12)', padding: '1px 4px', borderRadius: 3 }}>
                ANTHROPIC_API_KEY
              </code>
              {' '}— поки зберігаємо шаблон без AI-контенту.
            </span>
          </div>

          {error && (
            <p style={{ fontSize: 13, color: '#f56565', margin: 0 }}>{error}</p>
          )}

          <CreateBtn
            onClick={handleCreate}
            disabled={!name.trim() || busy || !project}
            busy={busy}
            accent={accent}
          />
        </div>
      </div>
    </div>
  );
}

function AccentSwatch({ name, active, disabled, onClick }) {
  const [hov, setHov] = useState(false);
  const color = accentColors[name];
  const bg    = accentBg[name];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={name}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        width: 32, height: 32, borderRadius: t.r.md,
        background: active ? bg : hov ? t.surface2 : t.surface1,
        border: `1.5px solid ${active ? color : hov ? t.borderHover : t.border}`,
        cursor: disabled ? 'default' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: t.trans, flexShrink: 0,
      }}
    >
      <div style={{
        width: active ? 12 : 8, height: active ? 12 : 8,
        borderRadius: '50%', background: color,
        transition: 'width 160ms cubic-bezier(0.32,0.72,0,1), height 160ms cubic-bezier(0.32,0.72,0,1)',
      }} />
    </button>
  );
}

function CreateBtn({ onClick, disabled, busy, accent }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const color = accentColors[accent];

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        alignSelf: 'flex-start',
        padding: '10px 20px',
        background: disabled ? t.surface2 : hov ? `${color}cc` : color,
        color: disabled ? t.textMuted : '#fff',
        border: 'none', borderRadius: t.r.lg,
        fontSize: 14, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', gap: 8,
      }}
    >
      {busy ? (
        <>
          <Spinner />
          Saving…
        </>
      ) : (
        <>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <rect x="1" y="1" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.4"/>
            <path d="M4.5 7h5M7 4.5v5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
          </svg>
          Create template
        </>
      )}
    </button>
  );
}

function Spinner() {
  return (
    <>
      <style>{`@keyframes cdp-spin { to { transform: rotate(360deg); } }`}</style>
      <span style={{
        width: 12, height: 12, borderRadius: '50%',
        border: '1.5px solid rgba(255,255,255,0.3)',
        borderTopColor: '#fff',
        display: 'inline-block',
        animation: 'cdp-spin 0.7s linear infinite',
        flexShrink: 0,
      }} />
    </>
  );
}

function BackBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: hov ? t.textSub : t.textMuted, fontSize: 13, fontFamily: t.font,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '0 0 24px', transition: 'color 150ms cubic-bezier(0.32,0.72,0,1)',
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      Back
    </button>
  );
}
