import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t, accentColors, accentBg } from '../tokens';

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function DeckCard({ deck, featured = false, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const color = accentColors[deck.accent] || t.accent;
  const bg = accentBg[deck.accent] || t.accentDim;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        background: hovered ? t.surface2 : t.surface1,
        border: `1px solid ${hovered ? t.borderHover : t.border}`,
        borderRadius: t.r.xl,
        padding: featured ? '28px 32px' : '22px 26px',
        cursor: 'pointer',
        transform: pressed ? 'scale(0.992)' : 'scale(1)',
        transition: t.trans,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 20,
        minHeight: featured ? 200 : 160,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Accent glow top-right */}
      <div style={{
        position: 'absolute',
        top: -40,
        right: -40,
        width: 120,
        height: 120,
        borderRadius: '50%',
        background: `radial-gradient(circle, ${bg.replace('0.08', '0.18')} 0%, transparent 70%)`,
        pointerEvents: 'none',
        transition: t.trans,
        opacity: hovered ? 1 : 0.5,
      }} />

      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 10px',
          background: bg,
          borderRadius: t.r.sm,
          border: `1px solid ${color}22`,
        }}>
          <div style={{
            width: 5,
            height: 5,
            borderRadius: '50%',
            background: color,
            flexShrink: 0,
          }} />
          <span style={{
            fontSize: 10,
            fontWeight: 600,
            color,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}>
            {deck.accent}
          </span>
        </div>

        {/* Arrow */}
        <div style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: t.surface3,
          border: `1px solid ${t.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          opacity: hovered ? 1 : 0,
          transform: hovered ? 'translate(0, 0)' : 'translate(-4px, 4px)',
          transition: t.trans,
        }}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 9.5L9.5 2.5M9.5 2.5H4.5M9.5 2.5V7.5" stroke={t.textSub} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </div>

      {/* Content */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2 style={{
          fontSize: featured ? 19 : 15,
          fontWeight: 600,
          color: t.text,
          lineHeight: 1.25,
          letterSpacing: '-0.02em',
        }}>
          {deck.title}
        </h2>
        {deck.tagline && (
          <p style={{
            fontSize: 12,
            color: t.textSub,
            lineHeight: 1.5,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}>
            {deck.tagline}
          </p>
        )}
        <p style={{
          fontSize: 11,
          color: t.textMuted,
          fontWeight: 500,
          marginTop: 2,
        }}>
          {formatDate(deck.date)}
        </p>
      </div>
    </div>
  );
}

export default function DeckList({ user }) {
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/decks/manifest.json')
      .then((r) => r.json())
      .then((data) => {
        // Deduplicate by slug
        const seen = new Set();
        const unique = (data.decks || []).filter((d) => {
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

  const firstName = user.user_metadata?.full_name?.split(' ')[0]
    || user.email?.split('@')[0]
    || 'you';

  return (
    <div style={{
      minHeight: '100dvh',
      background: t.bg,
      fontFamily: t.font,
      color: t.text,
    }}>
      {/* Header */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 40px',
        height: 60,
        background: 'rgba(13,13,13,0.85)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: `1px solid ${t.border}`,
      }}>
        <img src="/logo.png" alt="Hily" style={{ height: 24, width: 'auto' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 13, color: t.textMuted, fontWeight: 400 }}>
            {user.email}
          </span>
          <SignOutButton loading={signingOut} onClick={handleSignOut} />
        </div>
      </header>

      {/* Content */}
      <main style={{ maxWidth: 1200, margin: '0 auto', padding: '56px 40px 80px' }}>

        {/* Page title */}
        <div style={{ marginBottom: 48 }}>
          <p style={{
            fontSize: 11,
            fontWeight: 600,
            color: t.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            marginBottom: 10,
          }}>
            Presentation library
          </p>
          <h1 style={{
            fontSize: 32,
            fontWeight: 700,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            color: t.text,
          }}>
            Good to see you, {firstName}.
          </h1>
        </div>

        {/* Deck grid */}
        {loading ? (
          <SkeletonGrid />
        ) : decks.length === 0 ? (
          <EmptyState />
        ) : (
          <BentoGrid decks={decks} navigate={navigate} />
        )}
      </main>
    </div>
  );
}

function BentoGrid({ decks, navigate }) {
  const [featured, ...rest] = decks;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Row 1: Featured + second */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: rest[0] ? '2fr 1fr' : '1fr',
        gap: 12,
      }}>
        <DeckCard
          deck={featured}
          featured
          onClick={() => navigate(`/viewer/${featured.slug}`)}
        />
        {rest[0] && (
          <DeckCard
            deck={rest[0]}
            onClick={() => navigate(`/viewer/${rest[0].slug}`)}
          />
        )}
      </div>

      {/* Remaining: 3-col grid */}
      {rest.length > 1 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12,
        }}>
          {rest.slice(1).map((deck) => (
            <DeckCard
              key={deck.slug}
              deck={deck}
              onClick={() => navigate(`/viewer/${deck.slug}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
        <SkeletonCard tall />
        <SkeletonCard />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {[0,1,2].map((i) => <SkeletonCard key={i} />)}
      </div>
    </div>
  );
}

function SkeletonCard({ tall = false }) {
  return (
    <div style={{
      background: t.surface1,
      border: `1px solid ${t.border}`,
      borderRadius: t.r.xl,
      padding: '24px',
      minHeight: tall ? 200 : 160,
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      overflow: 'hidden',
      position: 'relative',
    }}>
      <div style={{ width: 60, height: 18, borderRadius: t.r.sm, background: t.surface3, position: 'relative', overflow: 'hidden' }}>
        <Shimmer />
      </div>
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ width: '70%', height: 16, borderRadius: t.r.sm, background: t.surface3, position: 'relative', overflow: 'hidden' }}>
          <Shimmer />
        </div>
        <div style={{ width: '90%', height: 12, borderRadius: t.r.sm, background: t.surface3, position: 'relative', overflow: 'hidden' }}>
          <Shimmer delay="0.15s" />
        </div>
        <div style={{ width: '40%', height: 10, borderRadius: t.r.sm, background: t.surface3, position: 'relative', overflow: 'hidden' }}>
          <Shimmer delay="0.3s" />
        </div>
      </div>
      <style>{`
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}

function Shimmer({ delay = '0s' }) {
  return (
    <div style={{
      position: 'absolute',
      inset: 0,
      background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.04), transparent)',
      animation: `shimmer 1.6s ${delay} ease-in-out infinite`,
    }} />
  );
}

function EmptyState() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '80px 40px',
      border: `1px dashed ${t.border}`,
      borderRadius: t.r.xl,
      gap: 12,
    }}>
      <div style={{
        width: 40, height: 40,
        background: t.surface2,
        borderRadius: t.r.md,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect x="1" y="3" width="16" height="12" rx="2" stroke={t.textMuted} strokeWidth="1.5"/>
          <path d="M5 7h8M5 10h5" stroke={t.textMuted} strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </div>
      <p style={{ fontSize: 14, color: t.textMuted }}>No decks in manifest.json</p>
    </div>
  );
}

function SignOutButton({ loading, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={loading}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '5px 14px',
        background: 'transparent',
        color: hovered ? t.textSub : t.textMuted,
        border: `1px solid ${hovered ? t.borderHover : t.border}`,
        borderRadius: t.r.md,
        cursor: 'pointer',
        fontSize: 13,
        fontFamily: t.font,
        fontWeight: 400,
        transition: t.trans,
        opacity: loading ? 0.5 : 1,
      }}
    >
      {loading ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
