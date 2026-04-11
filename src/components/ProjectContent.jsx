import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors, accentBg } from '../tokens';

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ── Template card ─────────────────────────────────────────── */
function TemplateCard({ template, onClick, delay = 0 }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const cardRef = useRef(null);
  const color = accentColors[template.accent] || t.accent;
  const bg    = accentBg[template.accent]    || t.accentDim;

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setRevealed(true); io.disconnect(); } },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <button
      ref={cardRef}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', flexDirection: 'column',
        textAlign: 'left', padding: '16px 18px',
        minHeight: 100,
        background: hov ? t.surface2 : t.surface1,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font,
        transform: `translateY(${revealed ? 0 : 12}px) scale(${pressed ? 0.98 : 1})`,
        opacity: revealed ? 1 : 0,
        transition: [
          `opacity 600ms ${t.ease}`,
          `transform 600ms ${t.ease}`,
          `background 200ms ${t.ease}`,
          `border-color 200ms ${t.ease}`,
        ].join(', '),
        transitionDelay: revealed ? `${delay}ms` : '0ms',
        gap: 12,
      }}
    >
      {/* Accent tag */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          padding: '3px 8px',
          background: hov ? bg.replace('0.1)', '0.15)') : bg,
          borderRadius: t.r.sm,
          border: `1px solid ${color}1a`,
        }}>
          <div style={{ width: 4, height: 4, borderRadius: '50%', background: color }} />
          <span style={{
            fontSize: 10, fontWeight: 600, color,
            textTransform: 'uppercase', letterSpacing: '0.07em',
          }}>
            {template.accent}
          </span>
        </div>
      </div>

      {/* Name */}
      <div>
        <h3 style={{
          fontSize: 13, fontWeight: 600, color: t.text,
          margin: 0, letterSpacing: '-0.01em',
        }}>
          {template.name}
        </h3>
        <p style={{ fontSize: 11, color: t.textMuted, margin: '4px 0 0' }}>
          {formatDate(template.created_at)}
        </p>
      </div>
    </button>
  );
}

/* ── Deck card (with thumbnail placeholder) ────────────────── */
function DeckCard({ deck, onClick, delay = 0 }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const cardRef = useRef(null);
  const color = accentColors[deck.accent] || t.accent;
  const bg    = accentBg[deck.accent]    || t.accentDim;

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setRevealed(true); io.disconnect(); } },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <button
      ref={cardRef}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', flexDirection: 'column',
        textAlign: 'left', padding: 0,
        background: hov ? t.surface2 : t.surface1,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font, overflow: 'hidden',
        transform: `translateY(${revealed ? 0 : 12}px) scale(${pressed ? 0.98 : 1})`,
        opacity: revealed ? 1 : 0,
        transition: [
          `opacity 600ms ${t.ease}`,
          `transform 600ms ${t.ease}`,
          `background 200ms ${t.ease}`,
          `border-color 200ms ${t.ease}`,
        ].join(', '),
        transitionDelay: revealed ? `${delay}ms` : '0ms',
      }}
    >
      {/* Thumbnail */}
      <div style={{
        width: '100%', aspectRatio: '16 / 9',
        background: `linear-gradient(135deg, ${color}22 0%, ${color}08 100%)`,
        borderBottom: `1px solid ${t.border}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: t.r.md,
          background: bg,
          border: `1px solid ${color}30`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ width: 4, height: 4, borderRadius: '50%', background: color }} />
        </div>
      </div>

      {/* Info */}
      <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '2px 6px',
            background: hov ? bg.replace('0.1)', '0.15)') : bg,
            borderRadius: t.r.sm,
            border: `1px solid ${color}1a`,
          }}>
            <div style={{ width: 3, height: 3, borderRadius: '50%', background: color }} />
            <span style={{ fontSize: 9, fontWeight: 600, color, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              {deck.accent}
            </span>
          </div>
          {deck.source === 'ai' && (
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '2px 6px',
              background: 'rgba(139,127,255,0.08)',
              borderRadius: t.r.sm,
              border: '1px solid rgba(139,127,255,0.18)',
            }}>
              <svg width="7" height="7" viewBox="0 0 8 8" fill="none">
                <path d="M4 0.5L4.8 3.2L7.5 4L4.8 4.8L4 7.5L3.2 4.8L0.5 4L3.2 3.2L4 0.5Z" fill="#8b7fff"/>
              </svg>
              <span style={{ fontSize: 9, fontWeight: 600, color: '#8b7fff', letterSpacing: '0.07em' }}>AI</span>
            </div>
          )}
        </div>
        <h3 style={{
          fontSize: 13, fontWeight: 600, color: t.text,
          margin: 0, letterSpacing: '-0.01em', lineHeight: 1.3,
        }}>
          {deck.title}
        </h3>
        <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>{formatDate(deck.date)}</p>
      </div>
    </button>
  );
}

/* ── Section header ────────────────────────────────────────── */
function SectionHeader({ title, count }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
      <h2 style={{
        fontSize: 13, fontWeight: 600, color: t.text,
        margin: 0, letterSpacing: '-0.01em',
      }}>
        {title}
      </h2>
      {count != null && (
        <span style={{
          fontSize: 11, fontWeight: 500, color: t.textMuted,
          background: t.surface2, border: `1px solid ${t.border}`,
          borderRadius: 20, padding: '1px 7px',
        }}>
          {count}
        </span>
      )}
    </div>
  );
}

/* ── CTA Button ────────────────────────────────────────────── */
function CtaButton({ children, onClick, primary }) {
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
        padding: '7px 14px',
        background: primary
          ? (hov ? t.accentHover : t.accent)
          : (hov ? t.surface3 : t.surface2),
        color: primary ? '#000' : t.textSub,
        border: primary ? 'none' : `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', gap: 6,
      }}
    >
      {children}
    </button>
  );
}

/* ── Skeleton ──────────────────────────────────────────────── */
function SkeletonCard({ tall }) {
  return (
    <div style={{
      background: t.surface1, border: `1px solid ${t.border}`,
      borderRadius: t.r['2xl'], overflow: 'hidden',
    }}>
      <style>{`@keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}`}</style>
      {tall && (
        <div style={{ aspectRatio: '16/9', background: t.surface2, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.035),transparent)', animation: 'shimmer 1.8s linear infinite' }} />
        </div>
      )}
      <div style={{ padding: tall ? '12px 14px' : '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {['40%', '70%', '30%'].map((w, i) => (
          <div key={i} style={{ width: w, height: i === 1 ? 13 : 10, borderRadius: t.r.sm, background: t.surface3, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.035),transparent)', animation: `shimmer 1.8s ${i * 0.12}s linear infinite` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Main component ────────────────────────────────────────── */
export default function ProjectContent({ projectId, projectName, orgSlug, projectSlug }) {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState([]);
  const [decks,     setDecks]     = useState([]);
  const [loading,   setLoading]   = useState(true);

  const fetchAll = useCallback(async () => {
    if (!projectId) return;

    const [templatesRes, manifestRes, dbDecksRes] = await Promise.allSettled([
      supabase
        .from('templates')
        .select('id, slug, name, accent, created_at')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false }),

      fetch('/decks/manifest.json').then(r => r.json()),

      supabase
        .from('decks')
        .select('id, slug, title, tagline, accent, date, status')
        .eq('project_id', projectId)
        .order('date', { ascending: false }),
    ]);

    if (templatesRes.status === 'fulfilled' && templatesRes.value?.data) {
      setTemplates(templatesRes.value.data);
    }

    const manifestDecks =
      manifestRes.status === 'fulfilled'
        ? (manifestRes.value.decks || []).map(d => ({ ...d, source: 'static' }))
        : [];

    const dbDecks =
      dbDecksRes.status === 'fulfilled' && dbDecksRes.value?.data
        ? dbDecksRes.value.data.map(d => ({ ...d, source: 'ai' }))
        : [];

    const seen = new Set();
    const all = [...dbDecks, ...manifestDecks].filter(d => {
      if (seen.has(d.slug)) return false;
      seen.add(d.slug);
      return true;
    });

    setDecks(all);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleDeckClick = (deck) => {
    navigate(deck.source === 'ai' ? `/g/${deck.slug}` : `/p/${deck.slug}`);
  };

  return (
    <div style={{ flex: 1, background: t.bg, fontFamily: t.font, color: t.text }}>
      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 32px 80px' }}>

        {/* Page header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 40 }}>
          <h1 style={{
            fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em',
            color: t.text, margin: 0,
          }}>
            {projectName}
          </h1>
          <div style={{ display: 'flex', gap: 8 }}>
            <CtaButton onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/create-template`)}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <rect x="1" y="1" width="10" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.3"/>
                <path d="M4 6h4M6 4v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              </svg>
              Generate template
            </CtaButton>
            <CtaButton primary onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/create`)}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M6 1L7 4.5L10.5 6L7 7L6 10.5L5 7L1.5 6L5 5L6 1Z" fill="currentColor"/>
              </svg>
              Generate deck
            </CtaButton>
          </div>
        </div>

        {/* Templates section */}
        <section style={{ marginBottom: 48 }}>
          <SectionHeader title="Templates" count={loading ? null : templates.length} />
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              {[0, 1].map(i => <SkeletonCard key={i} />)}
            </div>
          ) : templates.length === 0 ? (
            <EmptySection
              icon={
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="1" width="14" height="14" rx="2" stroke={t.textMuted} strokeWidth="1.3"/>
                  <path d="M5 8h6M8 5v6" stroke={t.textMuted} strokeWidth="1.3" strokeLinecap="round"/>
                </svg>
              }
              label="No templates yet"
              action="Generate template"
              onAction={() => navigate(`/app/${orgSlug}/${projectSlug}/create-template`)}
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              {templates.map((tmpl, i) => (
                <TemplateCard
                  key={tmpl.id}
                  template={tmpl}
                  delay={i * 60}
                  onClick={() => navigate(`/app/${orgSlug}/${projectSlug}/templates/${tmpl.slug}`)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Decks section */}
        <section>
          <SectionHeader title="Decks" count={loading ? null : decks.length} />
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
              {[0, 1, 2].map(i => <SkeletonCard key={i} tall />)}
            </div>
          ) : decks.length === 0 ? (
            <EmptySection
              icon={
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="3" width="14" height="10" rx="1.5" stroke={t.textMuted} strokeWidth="1.3"/>
                  <path d="M4 7h8M4 10h5" stroke={t.textMuted} strokeWidth="1.3" strokeLinecap="round"/>
                </svg>
              }
              label="No decks yet"
              action="Generate deck"
              onAction={() => navigate(`/app/${orgSlug}/${projectSlug}/create`)}
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
              {decks.map((deck, i) => (
                <DeckCard
                  key={deck.slug}
                  deck={deck}
                  delay={i * 60}
                  onClick={() => handleDeckClick(deck)}
                />
              ))}
            </div>
          )}
        </section>

      </main>
    </div>
  );
}

function EmptySection({ icon, label, action, onAction }) {
  const [hov, setHov] = useState(false);
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 12,
      padding: '40px 32px',
      border: `1px dashed ${t.border}`,
      borderRadius: t.r['2xl'],
    }}>
      <div style={{
        width: 32, height: 32, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r.lg,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {icon}
      </div>
      <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>{label}</p>
      {onAction && (
        <button
          onClick={onAction}
          style={{
            padding: '6px 14px',
            background: hov ? t.surface3 : t.surface2,
            color: t.textSub,
            border: `1px solid ${t.border}`,
            borderRadius: t.r.lg,
            fontSize: 12, fontWeight: 500, fontFamily: t.font,
            cursor: 'pointer', transition: t.trans,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = t.surface3; }}
          onMouseLeave={e => { e.currentTarget.style.background = t.surface2; }}
        >
          {action}
        </button>
      )}
    </div>
  );
}
