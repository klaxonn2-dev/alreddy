import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors, accentBg } from '../tokens';
import Button from '../components/Button';

const ACCENTS = ['violet', 'sky', 'teal', 'lime', 'amber', 'rose', 'lavender', 'azure', 'mint', 'sage', 'honey', 'blush'];

export default function CreateDeckPage() {
  const { orgSlug, projectSlug } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [accent, setAccent] = useState('coral');
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState('');
  const [error, setError] = useState('');
  const [promptFocused, setPromptFocused] = useState(false);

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

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || busy || !project) return;
    setBusy(true);
    setError('');
    setPhase('thinking');

    const phaseTimer = setTimeout(() => setPhase('building'), 5000);

    const { data, error: fnErr } = await supabase.functions.invoke('generate-slides', {
      body: { prompt: trimmed, project_id: project.id, accent },
    });

    clearTimeout(phaseTimer);

    if (fnErr || !data?.slug) {
      setError(fnErr?.message || data?.error || 'Generation failed. Try again.');
      setBusy(false);
      setPhase('');
      return;
    }

    navigate(`/g/${data.slug}`);
  };

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 600, margin: '0 auto' }}>
        {/* Back */}
        <BackBtn onClick={() => navigate(-1)} />

        {/* Heading */}
        <div style={{ marginBottom: 32, marginTop: 4 }}>
          <h1 style={{
            fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em',
            color: t.text, margin: 0,
          }}>
            Generate deck
          </h1>
          {project && (
            <p style={{ fontSize: 13, color: t.textMuted, margin: '5px 0 0' }}>
              in {project.name}
            </p>
          )}
        </div>

        {/* Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Prompt textarea */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>
              What's this deck about?
            </span>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder="Q2 results: DAU up 18%, revenue ₴4.2M, feature adoption insights and H2 roadmap"
              rows={5}
              disabled={busy}
              onFocus={() => setPromptFocused(true)}
              onBlur={() => setPromptFocused(false)}
              onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleGenerate(); }}
              style={{
                background: t.surface1,
                border: `1px solid ${promptFocused ? accentColors[accent] : t.border}`,
                borderRadius: t.r.lg, padding: '12px 14px',
                fontSize: 14, color: t.text, fontFamily: t.font,
                resize: 'vertical', outline: 'none', lineHeight: 1.6,
                opacity: busy ? 0.55 : 1,
                transition: 'border-color 150ms cubic-bezier(0.32,0.72,0,1), opacity 200ms cubic-bezier(0.32,0.72,0,1)',
              }}
            />
            <span style={{ fontSize: 11, color: t.textMuted }}>
              ⌘↵ to generate · be specific for best results
            </span>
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

          {/* API key not yet configured */}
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
              ANTHROPIC_API_KEY не налаштовано — генерація поки недоступна.
              Задеплойте Edge Function і додайте ключ через{' '}
              <code style={{ fontFamily: 'monospace', background: 'rgba(255,193,64,0.12)', padding: '1px 4px', borderRadius: 3 }}>
                supabase secrets set
              </code>
              .
            </span>
          </div>

          {error && (
            <p style={{ fontSize: 13, color: '#f56565', margin: 0 }}>{error}</p>
          )}

          <Button onClick={handleGenerate} disabled={!prompt.trim() || !project} busy={busy}>
            {busy ? (phase === 'building' ? 'Building slides…' : 'Thinking…') : 'Generate deck'}
          </Button>
        </div>
    </div>
  );
}

function AccentSwatch({ name, active, disabled, onClick }) {
  const [hov, setHov] = useState(false);
  const color = accentColors[name];
  const bg = accentBg[name];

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
        transition: t.trans,
        flexShrink: 0,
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
