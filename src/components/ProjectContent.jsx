import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors, accentBg } from '../tokens';

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ── Template card ─────────────────────────────────────────── */
function TemplateCard({ template, onClick, delay = 0 }) {
  const [revealed, setRevealed] = useState(false);
  const cardRef = useRef(null);
  const color = accentColors[template.accent] || t.accent;
  const bg    = accentBg[template.accent]    || null;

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

  const previewGrad = bg
    ? `linear-gradient(160deg, ${bg.replace('0.1)', '0.22)')} 0%, ${t.surface2} 100%)`
    : t.surface2;

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick?.(); }}
      style={{
        display: 'flex', flexDirection: 'column',
        textAlign: 'left',
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer', fontFamily: t.font,
        transform: `translateY(${revealed ? 0 : 12}px)`,
        opacity: revealed ? 1 : 0,
        transition: `opacity 600ms ${t.ease}, transform 600ms ${t.ease}`,
        transitionDelay: revealed ? `${delay}ms` : '0ms',
      }}
    >
      {/* Preview — 3D slide stack, top corners match card radius */}
      <div style={{
        height: 136,
        background: previewGrad,
        borderRadius: `${t.r['2xl']} ${t.r['2xl']} 0 0`,
        overflow: 'hidden',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <SlideStack color={color} />
      </div>

      {/* Content */}
      <div style={{ padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {template.accent && (
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '3px 8px',
              background: bg || t.accentDim,
              borderRadius: t.r.sm,
              border: `1px solid ${color}1a`,
            }}>
              <div style={{ width: 4, height: 4, borderRadius: '50%', background: color }} />
              <span style={{ fontSize: 10, fontWeight: 600, color, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {template.accent}
              </span>
            </div>
          )}
        </div>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: t.text, margin: 0, letterSpacing: '-0.01em' }}>
          {template.name}
        </h3>
        <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>
          {formatDate(template.created_at)}
        </p>
      </div>
    </div>
  );
}

/* Slide content variants for the 3D stack */
function SlideInner({ variant, color }) {
  const bar = (h, op) => (
    <div style={{ width: 11, height: h, background: color, borderRadius: '2px 2px 0 0', opacity: op, flexShrink: 0 }} />
  );
  const line = (w, op) => (
    <div style={{ height: 3, width: w, background: `rgba(255,255,255,${op})`, borderRadius: 2 }} />
  );

  if (variant === 0) return (
    <div style={{ padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ height: 3, width: 24, background: color, borderRadius: 1, opacity: 0.8 }} />
      <div style={{ height: 5, width: '72%', background: 'rgba(255,255,255,0.22)', borderRadius: 2 }} />
      {line('88%', 0.07)}
      {line('60%', 0.06)}
      <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', marginTop: 5 }}>
        {[18, 28, 14, 24, 20].map((h, i) => bar(h, i === 1 ? 0.85 : 0.45))}
        <div style={{ flex: 1, paddingLeft: 6, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {line('100%', 0.07)}{line('80%', 0.05)}
        </div>
      </div>
    </div>
  );

  if (variant === 1) return (
    <div style={{ padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {line('52%', 0.18)}
      <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', marginTop: 6 }}>
        {[20, 32, 16, 26, 22, 12].map((h, i) => bar(h, i % 2 === 0 ? 0.5 : 0.75))}
      </div>
    </div>
  );

  return (
    <div style={{ padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 5 }}>
      {line('62%', 0.16)}
      {line('84%', 0.07)}
      {line('70%', 0.06)}
      {line('78%', 0.05)}
    </div>
  );
}

function SlideStack({ color }) {
  const slides = [
    { top: 14, left: 22, tz: -20, opacity: 0.3, blur: '0.5px', shadow: 'none' },
    { top: 7,  left: 11, tz: -10, opacity: 0.6, blur: 'none',  shadow: 'none' },
    { top: 0,  left: 0,  tz: 0,   opacity: 1,   blur: 'none',  shadow: '6px 10px 28px rgba(0,0,0,0.55)' },
  ];
  return (
    <div style={{ position: 'relative', width: 186, height: 108 }}>
      {slides.map((s, i) => (
        <div key={i} style={{
          position: 'absolute',
          width: 148, height: 88,
          top: s.top, left: s.left,
          background: '#1c1c2e',
          borderRadius: 4,
          border: '1px solid rgba(255,255,255,0.1)',
          overflow: 'hidden',
          transform: `perspective(460px) rotateX(6deg) rotateY(-12deg) translateZ(${s.tz}px)`,
          opacity: s.opacity,
          filter: s.blur !== 'none' ? `blur(${s.blur})` : 'none',
          boxShadow: s.shadow,
        }}>
          <SlideInner variant={i} color={color} />
        </div>
      ))}
    </div>
  );
}

/* ── Deck card (with thumbnail placeholder) ────────────────── */
function DeckCard({ deck, onClick, onDelete, onDuplicate, delay = 0 }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const cardRef = useRef(null);
  const color = accentColors[deck.accent] || t.accent;
  const isStatic = deck.source !== 'ai';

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

  const handleContextMenu = (e) => {
    e.preventDefault();
    setMenuPos({ x: e.clientX, y: e.clientY });
  };

  const handleCopyLink = () => {
    const path = isStatic ? `/p/${deck.slug}` : `/g/${deck.slug}`;
    navigator.clipboard.writeText(window.location.origin + path);
  };

  return (
    <div
      ref={cardRef}
      style={{
        position: 'relative',
        opacity: revealed ? 1 : 0,
        transform: `translateY(${revealed ? 0 : 12}px)`,
        transition: `opacity 600ms ${t.ease}, transform 600ms ${t.ease}`,
        transitionDelay: revealed ? `${delay}ms` : '0ms',
      }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onContextMenu={handleContextMenu}
    >
      <button
        onClick={onClick}
        onMouseDown={() => setPressed(true)}
        onMouseUp={() => setPressed(false)}
        style={{
          display: 'flex', flexDirection: 'column',
          textAlign: 'left', padding: 0, width: '100%',
          background: 'transparent', border: 'none',
          cursor: 'pointer', fontFamily: t.font,
        }}
      >
        {/* Thumbnail */}
        <div style={{
          width: '100%', aspectRatio: '16 / 9',
          background: `linear-gradient(135deg, ${color}22 0%, ${color}08 100%)`,
          border: `1px solid ${hov ? t.borderHover : t.border}`,
          borderRadius: t.r['2xl'],
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, overflow: 'hidden',
          transform: pressed ? 'scale(0.98)' : hov ? 'translateY(-5px)' : 'translateY(0)',
          transition: `transform 300ms cubic-bezier(0.23,1,0.32,1), border-color 200ms ease`,
        }}>
          <div style={{
            width: 28, height: 28, borderRadius: t.r.md,
            background: `${color}18`,
            border: `1px solid ${color}28`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{ width: 4, height: 4, borderRadius: '50%', background: color, opacity: 0.7 }} />
          </div>
        </div>

        {/* Info */}
        <div style={{ padding: '10px 2px 0', display: 'flex', flexDirection: 'column', gap: 3 }}>
          <h3 style={{
            fontSize: 13, fontWeight: 600, color: t.text,
            margin: 0, letterSpacing: '-0.01em', lineHeight: 1.3,
          }}>
            {deck.title}
          </h3>
          <p style={{ fontSize: 11, color: t.textMuted, margin: 0 }}>{formatDate(deck.date)}</p>
        </div>
      </button>

      {/* Three-dot button — shown on hover, floats over thumbnail */}
      <button
        onClick={(e) => { e.stopPropagation(); setMenuPos({ x: e.clientX, y: e.clientY }); }}
        style={{
          position: 'absolute',
          top: 8, right: 8,
          width: 26, height: 26,
          background: 'rgba(0,0,0,0.45)',
          border: 'none', borderRadius: t.r.md,
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2.5,
          opacity: hov ? 1 : 0,
          transition: 'opacity 150ms ease',
          backdropFilter: 'blur(4px)',
          zIndex: 2,
        }}
      >
        {[0, 1, 2].map(i => (
          <div key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: '#fff', flexShrink: 0 }} />
        ))}
      </button>

      {/* Context menu */}
      {menuPos && (
        <DeckContextMenu
          pos={menuPos}
          onClose={() => setMenuPos(null)}
          onOpen={() => { onClick(); setMenuPos(null); }}
          onDuplicate={!isStatic && onDuplicate ? () => { onDuplicate(); setMenuPos(null); } : null}
          onCopyLink={() => { handleCopyLink(); setMenuPos(null); }}
          onDelete={!isStatic && onDelete ? () => { onDelete(); setMenuPos(null); } : null}
        />
      )}
    </div>
  );
}

function DeckContextMenu({ pos, onClose, onOpen, onDuplicate, onCopyLink, onDelete }) {
  const ref = useRef(null);

  useEffect(() => {
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const menuWidth = 164;
  const menuHeight = onDelete ? 124 : 88;
  const x = pos.x + menuWidth > window.innerWidth ? pos.x - menuWidth : pos.x;
  const y = pos.y + menuHeight > window.innerHeight ? pos.y - menuHeight : pos.y;

  return createPortal(
    <div
      ref={ref}
      onClick={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: y, left: x,
        zIndex: 1000,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r.xl,
        padding: 4,
        minWidth: menuWidth,
        boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
        fontFamily: t.font,
      }}
    >
      <ContextMenuItem onClick={onOpen}>Open</ContextMenuItem>
      {onDuplicate && <ContextMenuItem onClick={onDuplicate}>Duplicate</ContextMenuItem>}
      <ContextMenuItem onClick={onCopyLink}>Copy link</ContextMenuItem>
      {onDelete && (
        <>
          <div style={{ height: 1, background: t.border, margin: '3px 4px' }} />
          <ContextMenuItem onClick={onDelete} danger>Delete</ContextMenuItem>
        </>
      )}
    </div>,
    document.body
  );
}

function ContextMenuItem({ children, onClick, danger }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center',
        width: '100%', padding: '7px 10px',
        background: hov ? (danger ? 'rgba(245,101,101,0.08)' : t.surface2) : 'transparent',
        border: 'none', borderRadius: t.r.md,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        fontSize: 13, color: danger ? '#f56565' : t.textSub,
        transition: 'background 150ms',
      }}
    >
      {children}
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
function CtaButton({ children, onClick, primary, disabled, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '7px 14px',
        background: disabled
          ? t.surface2
          : primary
            ? (hov ? t.accentHover : t.accent)
            : (hov ? t.surface3 : t.surface2),
        color: disabled ? t.textMuted : primary ? t.btnPrimaryText : t.textSub,
        border: primary && !disabled ? 'none' : `1px solid ${hov && !disabled ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: disabled ? 'not-allowed' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', gap: 6,
        opacity: disabled ? 0.5 : 1,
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
export default function ProjectContent({ projectId, projectName, orgSlug, projectSlug, planLimits }) {
  const navigate = useNavigate();
  const [templates,  setTemplates]  = useState([]);
  const [decks,      setDecks]      = useState([]);
  const [dbDeckCount, setDbDeckCount] = useState(0);
  const [loading,    setLoading]    = useState(true);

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
    setDbDeckCount(dbDecks.length);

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

  const handleDeleteDeck = useCallback(async (deck) => {
    const { error } = await supabase.from('decks').delete().eq('id', deck.id);
    if (!error) {
      setDecks(prev => prev.filter(d => d.id !== deck.id));
      setDbDeckCount(prev => prev - 1);
    }
  }, []);

  const handleDuplicateDeck = useCallback(async (deck) => {
    const newSlug = `${deck.slug}-copy-${Date.now().toString(36)}`;
    const { data, error } = await supabase.from('decks').insert({
      project_id: projectId,
      slug: newSlug,
      title: `${deck.title} (copy)`,
      tagline: deck.tagline,
      accent: deck.accent,
      date: new Date().toISOString().split('T')[0],
      status: deck.status,
    }).select().single();
    if (!error && data) {
      setDecks(prev => [{ ...data, source: 'ai' }, ...prev]);
      setDbDeckCount(prev => prev + 1);
    }
  }, [projectId]);

  const maxTemplates = planLimits?.max_templates ?? Infinity;
  const maxDecks     = planLimits?.max_decks     ?? Infinity;
  const templatesFull = !loading && templates.length >= maxTemplates;
  const decksFull     = !loading && dbDeckCount   >= maxDecks;

  return (
    <div style={{ flex: 1, background: t.bg, fontFamily: t.font, color: t.text }}>
      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 32px 80px' }}>

        {/* Page header */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 40 }}>
          <div>
            <p style={{
              fontSize: 11, fontWeight: 600, color: t.textMuted,
              textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0,
            }}>
              Project
            </p>
            <h1 style={{
              fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em',
              color: t.text, margin: '6px 0 0',
            }}>
              {projectName}
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <CtaButton
              disabled={templatesFull}
              title={templatesFull ? `Free plan allows ${maxTemplates} template` : undefined}
              onClick={() => !templatesFull && navigate(`/app/${orgSlug}/${projectSlug}/create-template`)}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <rect x="1" y="1" width="10" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.3"/>
                <path d="M4 6h4M6 4v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              </svg>
              Generate template
            </CtaButton>
            <CtaButton
              primary
              disabled={decksFull}
              title={decksFull ? `Free plan allows ${maxDecks} decks` : undefined}
              onClick={() => !decksFull && navigate(`/app/${orgSlug}/${projectSlug}/create`)}
            >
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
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
                  delay={templates.length * 50 + 80 + i * 60}
                  onClick={() => handleDeckClick(deck)}
                  onDelete={() => handleDeleteDeck(deck)}
                  onDuplicate={() => handleDuplicateDeck(deck)}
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
