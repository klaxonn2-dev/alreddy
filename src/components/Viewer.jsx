import { useState, useRef, useCallback, useEffect } from 'react';
import { useStorage, useMutation, useSelf, useUpdateMyPresence } from '../liveblocks.config';
import { t } from '../tokens';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';
import PresenceBar from './PresenceBar';
import CursorOverlay from './CursorOverlay';
import DrawingCanvas from './DrawingCanvas';

export default function Viewer({ slug, user }) {
  const [slideCount, setSlideCount] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasJoined, setHasJoined] = useState(false);
  const containerRef = useRef(null);
  const frameRef = useRef(null);

  const currentSlide = useStorage((root) => root.currentSlide);
  const presenterId = useStorage((root) => root.presenterId);
  const presenterName = useStorage((root) => root.presenterName);
  const self = useSelf();
  const isPresenter = !!presenterId && self?.id === presenterId;
  const sessionActive = !!presenterId;
  const updateMyPresence = useUpdateMyPresence();

  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  const startPresentation = useMutation(({ storage }, { userId, userName }) => {
    storage.set('presenterId', userId);
    storage.set('presenterName', userName);
  }, []);

  const takeControl = useMutation(({ storage }, { userId, userName }) => {
    storage.set('presenterId', userId);
    storage.set('presenterName', userName);
  }, []);

  const endPresentation = useMutation(({ storage }) => {
    storage.set('presenterId', null);
    storage.set('presenterName', '');
  }, []);

  // Sync iframe when Liveblocks currentSlide changes
  useEffect(() => {
    if (currentSlide !== null && currentSlide !== undefined) {
      frameRef.current?.goTo(currentSlide);
    }
  }, [currentSlide]);

  // Fullscreen listener
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Keyboard navigation (when React container has focus, not iframe)
  useEffect(() => {
    if (!isPresenter) return;
    const handler = (e) => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      const active = currentSlide ?? 0;
      const total = slideCount;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        const next = Math.min(active + 1, total - 1);
        if (next !== active) { e.preventDefault(); goToSlide(next); }
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        const prev = Math.max(active - 1, 0);
        if (prev !== active) { e.preventDefault(); goToSlide(prev); }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isPresenter, currentSlide, slideCount, goToSlide]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }, []);

  const handleSlideChange = useCallback((idx) => {
    if (isPresenter) goToSlide(idx);
  }, [isPresenter, goToSlide]);

  const handleMouseMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    updateMyPresence({
      cursor: {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      },
    });
  }, [updateMyPresence]);

  const handleMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null });
  }, [updateMyPresence]);

  const handleSelect = useCallback((idx) => {
    if (!isPresenter) return;
    goToSlide(idx);
  }, [isPresenter, goToSlide]);

  const handleReorder = useCallback((newOrder) => {
    frameRef.current?.reorder(newOrder);
  }, []);

  const myName = user.user_metadata?.full_name?.split(' ')[0]
    || user.email?.split('@')[0]
    || 'You';

  const handleStartPresentation = () => {
    startPresentation({ userId: user.id, userName: myName });
    setHasJoined(true);
  };

  const handleTakeControl = () => {
    takeControl({ userId: user.id, userName: myName });
    setHasJoined(true);
  };

  const handleJoin = () => {
    setHasJoined(true);
  };

  const active = currentSlide ?? 0;
  const total = slideCount;

  const navPrev = () => {
    if (!isPresenter) return;
    const prev = Math.max(active - 1, 0);
    if (prev !== active) goToSlide(prev);
  };

  const navNext = () => {
    if (!isPresenter) return;
    const next = Math.min(active + 1, total - 1);
    if (next !== active) goToSlide(next);
  };

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        background: t.bg,
        fontFamily: t.font,
        overflow: 'hidden',
      }}
    >
      {/* Top bar */}
      {!isFullscreen && (
        <div style={{
          height: 52,
          background: t.bg,
          borderBottom: `1px solid ${t.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          flexShrink: 0,
          gap: 12,
          zIndex: 10,
        }}>
          {/* Left: back + slug */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <BackButton />
            <div style={{ width: 1, height: 16, background: t.border, flexShrink: 0 }} />
            <span style={{
              fontSize: 12, color: t.textMuted, fontWeight: 500,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {slug}
            </span>
          </div>

          {/* Center: nav + counter + presence */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <NavButton onClick={navPrev} disabled={!isPresenter || active === 0} title="Previous (←)">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M7.5 9.5L4 6L7.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavButton>
            <span style={{
              fontSize: 12, color: t.textMuted, fontVariantNumeric: 'tabular-nums',
              fontWeight: 500, minWidth: 40, textAlign: 'center',
            }}>
              {active + 1} / {total}
            </span>
            <NavButton onClick={navNext} disabled={!isPresenter || active === total - 1} title="Next (→)">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavButton>
            <div style={{ width: 1, height: 16, background: t.border }} />
            <PresenceBar />
          </div>

          {/* Right: session controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <SessionControl
              sessionActive={sessionActive}
              isPresenter={isPresenter}
              hasJoined={hasJoined}
              presenterName={presenterName}
              onStart={handleStartPresentation}
              onJoin={handleJoin}
              onTakeControl={handleTakeControl}
              onEnd={endPresentation}
            />

            <TopBarButton onClick={toggleFullscreen} icon title="Present fullscreen">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1 5V1.5A.5.5 0 0 1 1.5 1H5M9 1h3.5a.5.5 0 0 1 .5.5V5M13 9v3.5a.5.5 0 0 1-.5.5H9M5 13H1.5a.5.5 0 0 1-.5-.5V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </TopBarButton>
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {!isFullscreen && (
          <Thumbnails
            slug={slug}
            slideCount={slideCount}
            activeSlide={active}
            isPresenter={isPresenter}
            onSelect={handleSelect}
            onReorder={handleReorder}
          />
        )}
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ flex: 1, position: 'relative', overflow: 'hidden' }}
        >
          <SlideFrame
            ref={frameRef}
            slug={slug}
            onSlideChange={handleSlideChange}
            onDeckInfo={setSlideCount}
          />
          <CursorOverlay />
          <DrawingCanvas activeSlide={active} isPresenter={isPresenter} />

          {isFullscreen && (
            <button
              onClick={toggleFullscreen}
              style={{
                position: 'absolute', top: 16, right: 16, zIndex: 20,
                padding: '6px 12px',
                background: t.surface2, color: t.textSub,
                border: `1px solid ${t.border}`,
                borderRadius: t.r.md, cursor: 'pointer',
                fontSize: 12, fontFamily: t.font, fontWeight: 500,
                transition: t.trans,
              }}
            >
              Exit
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Session control widget ─────────────────────────────── */
function SessionControl({ sessionActive, isPresenter, hasJoined, presenterName, onStart, onJoin, onTakeControl, onEnd }) {
  // No active session → everyone sees "Start Presentation"
  if (!sessionActive) {
    return (
      <TopBarButton onClick={onStart} accent>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2 1.5L8.5 5L2 8.5V1.5Z" fill="currentColor"/>
        </svg>
        Start presentation
      </TopBarButton>
    );
  }

  // Active session, you are presenter
  if (isPresenter) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 5,
          padding: '3px 10px',
          background: `${t.accent}18`,
          border: `1px solid ${t.accent}30`,
          borderRadius: t.r.md,
        }}>
          {/* Live dot */}
          <div style={{ position: 'relative', width: 6, height: 6 }}>
            <div style={{
              position: 'absolute', inset: 0, borderRadius: '50%',
              background: t.accent, opacity: 0.4,
              animation: 'pulse 1.8s ease-in-out infinite',
            }} />
            <div style={{
              position: 'absolute', inset: 1, borderRadius: '50%',
              background: t.accent,
            }} />
            <style>{`@keyframes pulse { 0%,100%{transform:scale(1);opacity:.4} 50%{transform:scale(2.2);opacity:0} }`}</style>
          </div>
          <span style={{ fontSize: 11, fontWeight: 600, color: t.accent, letterSpacing: '0.04em' }}>
            Presenting
          </span>
        </div>
        <TopBarButton onClick={onEnd}>
          End
        </TopBarButton>
      </div>
    );
  }

  // Active session, you are a viewer who hasn't joined yet
  if (!hasJoined) {
    return (
      <TopBarButton onClick={onJoin} accent>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M3.5 1.5H2a.5.5 0 0 0-.5.5v6a.5.5 0 0 0 .5.5h1.5M6.5 7L8.5 5 6.5 3M8.5 5H4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Join {presenterName ? `${presenterName}'s session` : 'session'}
      </TopBarButton>
    );
  }

  // Active session, viewer who has joined
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '3px 10px',
        background: t.surface2,
        border: `1px solid ${t.border}`,
        borderRadius: t.r.md,
      }}>
        <div style={{ width: 5, height: 5, borderRadius: '50%', background: t.textMuted }} />
        <span style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, letterSpacing: '0.04em' }}>
          Viewer
        </span>
      </div>
      <TopBarButton onClick={onTakeControl}>
        Take control
      </TopBarButton>
    </div>
  );
}

/* ── Reusable buttons ───────────────────────────────────── */
function BackButton() {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={() => window.history.back()}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title="Back to decks"
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 28, height: 28, borderRadius: t.r.md,
        background: hovered ? t.surface2 : 'transparent',
        border: `1px solid ${hovered ? t.border : 'transparent'}`,
        cursor: 'pointer',
        color: hovered ? t.textSub : t.textMuted,
        transition: t.trans, flexShrink: 0,
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 11L5 7L9 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}

function NavButton({ children, onClick, disabled, title }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 26, height: 26, borderRadius: t.r.md,
        background: hovered && !disabled ? t.surface2 : 'transparent',
        border: `1px solid ${hovered && !disabled ? t.border : 'transparent'}`,
        cursor: disabled ? 'default' : 'pointer',
        color: disabled ? t.textMuted : (hovered ? t.text : t.textSub),
        opacity: disabled ? 0.3 : 1,
        transition: t.trans, flexShrink: 0,
      }}
    >
      {children}
    </button>
  );
}

function TopBarButton({ children, onClick, accent = false, icon = false, title }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: icon ? '5px 8px' : '5px 12px',
        background: accent
          ? (hovered ? t.accent : `${t.accent}18`)
          : (hovered ? t.surface3 : t.surface2),
        color: accent ? (hovered ? '#fff' : t.accent) : t.textSub,
        border: `1px solid ${accent ? (hovered ? t.accent : `${t.accent}30`) : t.border}`,
        borderRadius: t.r.md,
        cursor: 'pointer', fontSize: 12,
        fontFamily: t.font, fontWeight: 500,
        transform: pressed ? 'scale(0.96)' : 'scale(1)',
        transition: t.trans, whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}
