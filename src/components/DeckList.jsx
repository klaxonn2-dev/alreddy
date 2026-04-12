import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors, accentBg } from '../tokens';

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function DeckCard({ deck, featured = false, onClick, delay = 0 }) {
  const [hov, setHov] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick?.(); }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        textAlign: 'left',
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer',
        fontFamily: t.font,
        transform: `translateY(${revealed ? 0 : 16}px)`,
        opacity: revealed ? 1 : 0,
        filter: revealed ? 'blur(0px)' : 'blur(3px)',
        transition: [
          `opacity 700ms ${t.ease}`,
          `transform 700ms ${t.ease}`,
          `filter 600ms ${t.ease}`,
        ].join(', '),
        transitionDelay: revealed ? `${delay}ms` : '0ms',
      }}
    >
      {/* Preview — edge-to-edge, top corners match card radius */}
      <div style={{
        width: '100%',
        height: featured ? 140 : 110,
        flexShrink: 0,
        borderRadius: `${t.r['2xl']} ${t.r['2xl']} 0 0`,
        overflow: 'hidden',
        background: `linear-gradient(160deg, ${bg.replace('0.1)', '0.22)')} 0%, ${t.surface2} 100%)`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <div style={{
          width: '70%', height: '70%',
          background: 'rgba(255,255,255,0.025)',
          borderRadius: 4,
          border: '1px solid rgba(255,255,255,0.06)',
          display: 'flex', flexDirection: 'column',
          padding: '10px 14px', gap: 7, justifyContent: 'center',
        }}>
          <div style={{ height: 5, width: '55%', background: 'rgba(255,255,255,0.14)', borderRadius: 2 }} />
          <div style={{ height: 3, width: '80%', background: 'rgba(255,255,255,0.06)', borderRadius: 2 }} />
          <div style={{ height: 3, width: '65%', background: 'rgba(255,255,255,0.05)', borderRadius: 2 }} />
        </div>
      </div>

      {/* Content */}
      <div style={{
        padding: featured ? '14px 20px 20px' : '12px 16px 16px',
        display: 'flex', flexDirection: 'column', gap: 7,
      }}>
        {/* Badges row + three-dot menu */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '3px 8px',
              background: bg,
              borderRadius: t.r.sm,
              border: `1px solid ${color}1a`,
            }}>
              <div style={{ width: 4, height: 4, borderRadius: '50%', background: color }} />
              <span style={{ fontSize: 10, fontWeight: 600, color, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {deck.accent}
              </span>
            </div>
            {deck.source === 'ai' && (
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '3px 7px',
                background: 'rgba(139,127,255,0.08)',
                borderRadius: t.r.sm,
                border: '1px solid rgba(139,127,255,0.18)',
              }}>
                <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                  <path d="M4 0.5L4.8 3.2L7.5 4L4.8 4.8L4 7.5L3.2 4.8L0.5 4L3.2 3.2L4 0.5Z" fill="#8b7fff"/>
                </svg>
                <span style={{ fontSize: 10, fontWeight: 600, color: '#8b7fff', letterSpacing: '0.07em' }}>AI</span>
              </div>
            )}
          </div>
          <div style={{ position: 'relative' }}>
            <DeckMenuTrigger
              visible={hov || menuOpen}
              active={menuOpen}
              onClick={(e) => { e.stopPropagation(); setMenuOpen(v => !v); }}
            />
            {menuOpen && <DeckDropdown deck={deck} onClose={() => setMenuOpen(false)} />}
          </div>
        </div>

        <h2 style={{
          fontSize: featured ? 17 : 14,
          fontWeight: 600,
          color: t.text,
          lineHeight: 1.3,
          letterSpacing: '-0.02em',
          margin: 0,
        }}>
          {deck.title}
        </h2>

        {deck.tagline && (
          <p style={{
            fontSize: 12,
            color: t.textSub,
            lineHeight: 1.5,
            margin: 0,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}>
            {deck.tagline}
          </p>
        )}

        <p style={{ fontSize: 11, color: t.textMuted, margin: '1px 0 0' }}>
          {formatDate(deck.date)}
        </p>
      </div>
    </div>
  );
}

export default function DeckList({ user, projectId, createPath }) {
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    const fetchAll = async () => {
      const [manifestResult, dbResult] = await Promise.allSettled([
        fetch('/decks/manifest.json').then(r => r.json()),
        projectId
          ? supabase
              .from('decks')
              .select('id, slug, title, tagline, accent, date, status')
              .eq('project_id', projectId)
              .order('date', { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);

      if (cancelled) return;

      const manifestDecks =
        manifestResult.status === 'fulfilled'
          ? (manifestResult.value.decks || []).map(d => ({ ...d, source: 'static' }))
          : [];

      const dbDecks =
        dbResult.status === 'fulfilled' && dbResult.value?.data
          ? dbResult.value.data.map(d => ({ ...d, source: 'ai' }))
          : [];

      // AI decks first (newest), then static. Deduplicate by slug.
      const seen = new Set();
      const all = [...dbDecks, ...manifestDecks].filter(d => {
        if (seen.has(d.slug)) return false;
        seen.add(d.slug);
        return true;
      });

      setDecks(all);
      setLoading(false);
    };

    fetchAll();
    return () => { cancelled = true; };
  }, [projectId]);

  const handleClick = (deck) => {
    navigate(deck.source === 'ai' ? `/g/${deck.slug}` : `/p/${deck.slug}`);
  };

  return (
    <div style={{ flex: 1, background: t.bg, fontFamily: t.font, color: t.text }}>
      <main style={{ maxWidth: 1160, margin: '0 auto', padding: '48px 32px 80px' }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
          marginBottom: 28,
        }}>
          <div>
            <p style={{
              fontSize: 11, fontWeight: 600, color: t.textMuted,
              textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0,
            }}>
              Presentations
            </p>
            <h1 style={{
              fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em',
              color: t.text, margin: '5px 0 0',
            }}>
              {loading ? '' : `${decks.length} deck${decks.length !== 1 ? 's' : ''}`}
            </h1>
          </div>
          {createPath && <GenerateBtn onClick={() => navigate(createPath)} />}
        </div>

        {/* Grid */}
        {loading
          ? <SkeletonGrid />
          : decks.length === 0
            ? <EmptyState onGenerate={createPath ? () => navigate(createPath) : null} />
            : <BentoGrid decks={decks} onDeckClick={handleClick} />
        }
      </main>
    </div>
  );
}

function DeckMenuTrigger({ visible, active, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseEnter={(e) => { e.stopPropagation(); setHov(true); }}
      onMouseLeave={(e) => { e.stopPropagation(); setHov(false); }}
      style={{
        width: 22, height: 22,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderRadius: t.r.sm,
        background: (hov || active) ? t.surface3 : 'transparent',
        border: 'none', cursor: 'pointer', padding: 0,
        color: (hov || active) ? t.textSub : t.textMuted,
        opacity: visible ? 1 : 0,
        transition: t.trans,
      }}
    >
      <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
        <circle cx="2.5" cy="6.5" r="1.1" fill="currentColor"/>
        <circle cx="6.5" cy="6.5" r="1.1" fill="currentColor"/>
        <circle cx="10.5" cy="6.5" r="1.1" fill="currentColor"/>
      </svg>
    </button>
  );
}

function DeckDropdown({ deck, onClose }) {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    function onKeyDown(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const url = deck.source === 'ai' ? `/g/${deck.slug}` : `/p/${deck.slug}`;

  return (
    <div
      ref={ref}
      style={{
        position: 'absolute', top: 'calc(100% + 4px)', right: 0,
        zIndex: 100,
        background: t.surface1,
        border: `1px solid ${t.border}`,
        borderRadius: t.r.xl,
        padding: 4,
        minWidth: 172,
        boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'scale(1)' : 'scale(0.95)',
        transformOrigin: 'top right',
        transition: 'opacity 150ms cubic-bezier(0.23,1,0.32,1), transform 150ms cubic-bezier(0.23,1,0.32,1)',
        fontFamily: t.font,
      }}
    >
      <DropItem onClick={() => { window.open(url, '_blank'); onClose(); }}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M5 2H2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1V7M8 1h3m0 0v3m0-3L5 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Open in new tab
      </DropItem>
      <DropItem onClick={onClose}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M8.5 1.5l2 2L3 11H1v-2L8.5 1.5z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Rename
      </DropItem>
      <div style={{ height: 1, background: t.border, margin: '3px 4px' }} />
      <DropItem danger onClick={onClose}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M1 3h10M4 3V2h4v1M5 5.5v4M7 5.5v4M2 3l.7 7A1 1 0 003.7 11h4.6a1 1 0 001-.93L10 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Delete
      </DropItem>
    </div>
  );
}

function DropItem({ children, onClick, danger }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        width: '100%', padding: '7px 10px',
        background: hov ? (danger ? 'rgba(245,101,101,0.08)' : t.surface2) : 'transparent',
        border: 'none', borderRadius: t.r.lg,
        cursor: 'pointer', fontFamily: t.font, textAlign: 'left',
        fontSize: 13,
        color: danger ? (hov ? '#f56565' : t.textSub) : (hov ? t.text : t.textSub),
        transition: 'background 150ms ease, color 150ms ease',
      }}
    >
      {children}
    </button>
  );
}

function GenerateBtn({ onClick }) {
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
        padding: '8px 14px',
        background: hov ? t.surface3 : t.surface2,
        color: t.textSub,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 500, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', gap: 6,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M6 1L7 4.5L10.5 6L7 7L6 10.5L5 7L1.5 6L5 5L6 1Z" fill="currentColor"/>
      </svg>
      Generate with AI
    </button>
  );
}

function BentoGrid({ decks, onDeckClick }) {
  const [featured, ...rest] = decks;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Row 1 */}
      <div style={{ display: 'grid', gridTemplateColumns: rest[0] ? '2fr 1fr' : '1fr', gap: 10 }}>
        <DeckCard deck={featured} featured delay={0} onClick={() => onDeckClick(featured)} />
        {rest[0] && <DeckCard deck={rest[0]} delay={80} onClick={() => onDeckClick(rest[0])} />}
      </div>
      {/* Remaining */}
      {rest.length > 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {rest.slice(1).map((deck, i) => (
            <DeckCard key={deck.slug} deck={deck} delay={(i + 2) * 70} onClick={() => onDeckClick(deck)} />
          ))}
        </div>
      )}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <style>{`@keyframes shimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(200%)} }`}</style>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
        <SkeletonCard tall /><SkeletonCard />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
        {[0,1,2].map(i => <SkeletonCard key={i} />)}
      </div>
    </div>
  );
}

function SkeletonCard({ tall = false }) {
  const shimmer = (delay = 0) => (
    <div style={{
      position: 'absolute', inset: 0,
      background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
      animation: `shimmer 1.8s ${delay}s linear infinite`,
    }} />
  );
  return (
    <div style={{
      background: t.surface1, border: `1px solid ${t.border}`,
      borderRadius: t.r['2xl'], display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {/* Preview skeleton */}
      <div style={{
        width: '100%', height: tall ? 140 : 110,
        background: t.surface2, position: 'relative', overflow: 'hidden',
        flexShrink: 0,
      }}>
        {shimmer(0)}
      </div>
      {/* Content skeleton */}
      <div style={{ padding: tall ? '14px 20px 20px' : '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {[{ w: 60, h: 14 }, { w: '75%', h: 13 }, { w: '90%', h: 11 }, { w: '45%', h: 10 }].map(({ w, h }, i) => (
          <div key={i} style={{
            width: w, height: h,
            borderRadius: t.r.sm, background: t.surface3,
            position: 'relative', overflow: 'hidden',
          }}>
            {shimmer(i * 0.12)}
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ onGenerate }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 14,
      padding: '72px 40px',
      border: `1px dashed ${t.border}`,
      borderRadius: t.r['2xl'],
    }}>
      <div style={{
        width: 36, height: 36, background: t.surface1,
        border: `1px solid ${t.border}`, borderRadius: t.r.lg,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <rect x="1" y="3" width="14" height="10" rx="1.5" stroke={t.textMuted} strokeWidth="1.3"/>
          <path d="M4 7h8M4 10h5" stroke={t.textMuted} strokeWidth="1.3" strokeLinecap="round"/>
        </svg>
      </div>
      <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>No decks yet</p>
      {onGenerate && (
        <EmptyGenerateBtn onClick={onGenerate} />
      )}
    </div>
  );
}

function EmptyGenerateBtn({ onClick }) {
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
        padding: '8px 16px',
        background: hov ? t.accentHover : t.accent,
        color: t.btnPrimaryText, border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
        display: 'flex', alignItems: 'center', gap: 6,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M6 1L7 4.5L10.5 6L7 7L6 10.5L5 7L1.5 6L5 5L6 1Z" fill="currentColor"/>
      </svg>
      Generate with AI
    </button>
  );
}
