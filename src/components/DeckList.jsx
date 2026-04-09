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
  const [pressed, setPressed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const cardRef = useRef(null);
  const color = accentColors[deck.accent] || t.accent;
  const bg = accentBg[deck.accent] || t.accentDim;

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
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: '100%',
        textAlign: 'left',
        padding: featured ? '24px' : '20px',
        minHeight: featured ? 188 : 156,
        background: hov ? t.surface2 : t.surface1,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r['2xl'],
        cursor: 'pointer',
        fontFamily: t.font,
        transform: `translateY(${revealed ? 0 : 16}px) scale(${pressed ? 0.995 : 1})`,
        opacity: revealed ? 1 : 0,
        filter: revealed ? 'blur(0px)' : 'blur(3px)',
        transition: [
          `opacity 700ms ${t.ease}`,
          `transform 700ms ${t.ease}`,
          `filter 600ms ${t.ease}`,
          `background 200ms ${t.ease}`,
          `border-color 200ms ${t.ease}`,
        ].join(', '),
        transitionDelay: revealed ? `${delay}ms` : '0ms',
        gap: 16,
      }}
    >
      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Accent tag */}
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
            {deck.accent}
          </span>
        </div>

        {/* Arrow — appears on hover */}
        <div style={{
          width: 22, height: 22,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          borderRadius: t.r.sm,
          background: hov ? t.surface3 : 'transparent',
          opacity: hov ? 1 : 0,
          transform: hov ? 'translate(0,0)' : 'translate(-3px, 3px)',
          transition: t.trans,
        }}>
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M2 8L8 2M8 2H3.5M8 2V6.5" stroke={t.textSub} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </div>

      {/* Content */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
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

        <p style={{ fontSize: 11, color: t.textMuted, margin: 0, marginTop: 2 }}>
          {formatDate(deck.date)}
        </p>
      </div>
    </button>
  );
}

export default function DeckList({ user }) {
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/decks/manifest.json')
      .then(r => r.json())
      .then(data => {
        const seen = new Set();
        const unique = (data.decks || []).filter(d => {
          if (seen.has(d.slug)) return false;
          seen.add(d.slug);
          return true;
        });
        setDecks(unique);
        setLoading(false);
      })
      .catch(() => { setDecks([]); setLoading(false); });
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    await supabase.auth.signOut();
  };

  const firstName = user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0] || 'there';

  return (
    <div style={{ minHeight: '100dvh', background: t.bg, fontFamily: t.font, color: t.text }}>
      {/* Header — solid, no blur */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 32px',
        height: 52,
        background: t.bg,
        borderBottom: `1px solid ${t.border}`,
      }}>
        <img src="/logo.png" alt="Hily" style={{ height: 22 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 12, color: t.textMuted }}>{user.email}</span>
          <GhostButton onClick={handleSignOut} disabled={signingOut}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </GhostButton>
        </div>
      </header>

      {/* Main */}
      <main style={{ maxWidth: 1160, margin: '0 auto', padding: '48px 32px 80px' }}>
        {/* Page header */}
        <div style={{ marginBottom: 40 }}>
          <p style={{
            fontSize: 11, fontWeight: 600, color: t.textMuted,
            textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8,
          }}>
            Presentation library
          </p>
          <h1 style={{
            fontSize: 28, fontWeight: 700,
            letterSpacing: '-0.03em', lineHeight: 1.15,
            color: t.text, margin: 0,
          }}>
            Hi, {firstName}.
          </h1>
        </div>

        {/* Grid */}
        {loading ? <SkeletonGrid /> : decks.length === 0 ? <EmptyState /> : <BentoGrid decks={decks} navigate={navigate} />}
      </main>
    </div>
  );
}

function BentoGrid({ decks, navigate }) {
  const [featured, ...rest] = decks;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Row 1 */}
      <div style={{ display: 'grid', gridTemplateColumns: rest[0] ? '2fr 1fr' : '1fr', gap: 10 }}>
        <DeckCard deck={featured} featured delay={0} onClick={() => navigate(`/viewer/${featured.slug}`)} />
        {rest[0] && <DeckCard deck={rest[0]} delay={80} onClick={() => navigate(`/viewer/${rest[0].slug}`)} />}
      </div>
      {/* Remaining */}
      {rest.length > 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {rest.slice(1).map((deck, i) => (
            <DeckCard key={deck.slug} deck={deck} delay={(i + 2) * 70} onClick={() => navigate(`/viewer/${deck.slug}`)} />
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
  return (
    <div style={{
      background: t.surface1, border: `1px solid ${t.border}`,
      borderRadius: t.r['2xl'], padding: 20,
      minHeight: tall ? 188 : 156, display: 'flex', flexDirection: 'column', gap: 12,
      overflow: 'hidden',
    }}>
      {[60, '70%', '90%', '40%'].map((w, i) => (
        <div key={i} style={{
          width: w, height: i === 0 ? 16 : i === 1 ? 14 : i === 2 ? 12 : 10,
          borderRadius: t.r.sm, background: t.surface3,
          position: 'relative', overflow: 'hidden',
          marginTop: i === 1 ? 'auto' : 0,
        }}>
          <div style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.035), transparent)',
            animation: `shimmer 1.8s ${i * 0.12}s ease-in-out infinite`,
          }} />
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 10,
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
      <p style={{ fontSize: 13, color: t.textMuted, margin: 0 }}>No decks in manifest.json</p>
    </div>
  );
}

function GhostButton({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: '4px 12px',
        background: hov ? t.surface2 : 'transparent',
        color: hov ? t.textSub : t.textMuted,
        border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.md,
        cursor: 'pointer', fontSize: 12, fontFamily: t.font,
        transition: t.trans, opacity: disabled ? 0.4 : 1,
      }}
    >
      {children}
    </button>
  );
}
