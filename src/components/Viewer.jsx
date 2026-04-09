import { useState, useRef, useCallback, useEffect } from 'react';
import { useStorage, useMutation, useSelf, useOthers, useUpdateMyPresence } from '../liveblocks.config';
import { t } from '../tokens';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';
import PresenceBar from './PresenceBar';
import CursorOverlay from './CursorOverlay';
import DrawingCanvas from './DrawingCanvas';

export default function Viewer({ slug, user }) {
  const [slideCount,  setSlideCount]  = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasJoined,   setHasJoined]   = useState(false);
  const [localSlide,  setLocalSlide]  = useState(0); // tracks current slide from iframe events
  const containerRef = useRef(null);
  const frameRef     = useRef(null);

  const currentSlide = useStorage((root) => root.currentSlide);
  const presenterId  = useStorage((root) => root.presenterId);
  const self   = useSelf();
  const others = useOthers();

  const isPresenter   = !!presenterId && self?.id === presenterId;
  const sessionActive = !!presenterId;

  // Resolve presenter display name from Liveblocks presence (no stale storage needed)
  const presenterName = (() => {
    if (!presenterId) return '';
    if (self?.id === presenterId) return self?.info?.name || '';
    return others.find(o => o.id === presenterId)?.info?.name || 'Someone';
  })();

  const updateMyPresence = useUpdateMyPresence();

  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  const claimPresenter = useMutation(({ storage }, userId) => {
    storage.set('presenterId', userId);
  }, []);

  const endPresentation = useMutation(({ storage }) => {
    storage.set('presenterId', null);
  }, []);

  // Sync iframe when Liveblocks currentSlide changes
  useEffect(() => {
    if (currentSlide !== null && currentSlide !== undefined) {
      frameRef.current?.goTo(currentSlide);
    }
  }, [currentSlide]);

  // Show/hide deck's own toolbars based on fullscreen state
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    frameRef.current?.setEmbedMode(!isFullscreen);
  }, [isFullscreen]);

  // Prevent page scroll while viewer is mounted
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Keyboard navigation when React (not iframe) has focus
  useEffect(() => {
    if (!isPresenter) return;
    const handler = (e) => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        const next = Math.min(localSlide + 1, slideCount - 1);
        if (next !== localSlide) { e.preventDefault(); goToSlide(next); }
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        const prev = Math.max(localSlide - 1, 0);
        if (prev !== localSlide) { e.preventDefault(); goToSlide(prev); }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isPresenter, localSlide, slideCount, goToSlide]);

  // Always track slide from iframe — this is the source of truth for sidebar + nav
  const handleSlideChange = useCallback((idx) => {
    setLocalSlide(idx);
    if (isPresenter) goToSlide(idx);
  }, [isPresenter, goToSlide]);

  const handleMouseMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    updateMyPresence({ cursor: { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height } });
  }, [updateMyPresence]);

  const handleMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null });
  }, [updateMyPresence]);

  // Clicking a thumbnail navigates for everyone; only presenter syncs others
  const handleSelect = useCallback((idx) => {
    setLocalSlide(idx);
    frameRef.current?.goTo(idx);
    if (isPresenter) goToSlide(idx);
  }, [isPresenter, goToSlide]);

  const handleReorder = useCallback((newOrder) => {
    frameRef.current?.reorder(newOrder);
  }, []);

  const myName = user.user_metadata?.full_name?.split(' ')[0]
    || user.email?.split('@')[0]
    || 'You';

  const handleStartPresentation = () => {
    // Call fullscreen FIRST — must stay within the user-gesture call stack
    containerRef.current?.requestFullscreen?.().catch(() => {});
    claimPresenter(user.id);
    setHasJoined(true);
  };

  const handleTakeControl = () => {
    claimPresenter(user.id);
    setHasJoined(true);
  };

  const active = localSlide;
  const total  = slideCount;

  const navPrev = () => { if (!isPresenter) return; const p = Math.max(active - 1, 0); if (p !== active) goToSlide(p); };
  const navNext = () => { if (!isPresenter) return; const n = Math.min(active + 1, total - 1); if (n !== active) goToSlide(n); };

  return (
    <div
      ref={containerRef}
      style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: t.bg, fontFamily: t.font, overflow: 'hidden', overscrollBehavior: 'none' }}
    >
      {/* Top bar */}
      {!isFullscreen && (
        <div style={{
          height: 52, background: t.bg, borderBottom: `1px solid ${t.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 16px', flexShrink: 0, gap: 12, zIndex: 10,
        }}>
          {/* Left */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <BackButton />
            <div style={{ width: 1, height: 16, background: t.border, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: t.textMuted, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {slug}
            </span>
          </div>

          {/* Center */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <NavButton onClick={navPrev} disabled={!isPresenter || active === 0} title="Previous (←)">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M7.5 9.5L4 6L7.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavButton>
            <span style={{ fontSize: 12, color: t.textMuted, fontVariantNumeric: 'tabular-nums', fontWeight: 500, minWidth: 40, textAlign: 'center' }}>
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

          {/* Right */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <SessionControl
              sessionActive={sessionActive}
              isPresenter={isPresenter}
              hasJoined={hasJoined}
              presenterName={presenterName}
              onStart={handleStartPresentation}
              onJoin={() => setHasJoined(true)}
              onTakeControl={handleTakeControl}
              onEnd={endPresentation}
            />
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
          <SlideFrame ref={frameRef} slug={slug} onSlideChange={handleSlideChange} onDeckInfo={setSlideCount} />
          <CursorOverlay />
          <DrawingCanvas activeSlide={active} isPresenter={isPresenter} />
        </div>
      </div>
    </div>
  );
}

/* ── Session widget ─────────────────────────────────────── */
function SessionControl({ sessionActive, isPresenter, hasJoined, presenterName, onStart, onJoin, onTakeControl, onEnd }) {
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
  if (isPresenter) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 10px', background: `${t.accent}18`, border: `1px solid ${t.accent}30`, borderRadius: t.r.md }}>
          <LiveDot />
          <span style={{ fontSize: 11, fontWeight: 600, color: t.accent, letterSpacing: '0.04em' }}>Presenting</span>
        </div>
        <TopBarButton onClick={onEnd}>End</TopBarButton>
      </div>
    );
  }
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
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '3px 10px', background: t.surface2, border: `1px solid ${t.border}`, borderRadius: t.r.md }}>
        <div style={{ width: 5, height: 5, borderRadius: '50%', background: t.textMuted }} />
        <span style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, letterSpacing: '0.04em' }}>Viewer</span>
      </div>
      <TopBarButton onClick={onTakeControl}>Take control</TopBarButton>
    </div>
  );
}

function LiveDot() {
  return (
    <div style={{ position: 'relative', width: 6, height: 6, flexShrink: 0 }}>
      <style>{`@keyframes lb-pulse{0%,100%{transform:scale(1);opacity:.4}50%{transform:scale(2.2);opacity:0}}`}</style>
      <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: t.accent, opacity: 0.4, animation: 'lb-pulse 1.8s ease-in-out infinite' }} />
      <div style={{ position: 'absolute', inset: 1, borderRadius: '50%', background: t.accent }} />
    </div>
  );
}

/* ── Shared buttons ─────────────────────────────────────── */
function BackButton() {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={() => window.history.back()} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} title="Back"
      style={{ display:'flex', alignItems:'center', justifyContent:'center', width:28, height:28, borderRadius:t.r.md, background:hov?t.surface2:'transparent', border:`1px solid ${hov?t.border:'transparent'}`, cursor:'pointer', color:hov?t.textSub:t.textMuted, transition:t.trans, flexShrink:0 }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M9 11L5 7L9 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
  );
}

function NavButton({ children, onClick, disabled, title }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled} title={title} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{ display:'flex', alignItems:'center', justifyContent:'center', width:26, height:26, borderRadius:t.r.md, background:hov&&!disabled?t.surface2:'transparent', border:`1px solid ${hov&&!disabled?t.border:'transparent'}`, cursor:disabled?'default':'pointer', color:disabled?t.textMuted:hov?t.text:t.textSub, opacity:disabled?0.3:1, transition:t.trans, flexShrink:0 }}>
      {children}
    </button>
  );
}

function TopBarButton({ children, onClick, accent = false, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} title={title} onMouseEnter={() => setHov(true)} onMouseLeave={() => { setHov(false); setPressed(false); }} onMouseDown={() => setPressed(true)} onMouseUp={() => setPressed(false)}
      style={{ display:'flex', alignItems:'center', gap:6, padding:'5px 12px', background:accent?(hov?t.accent:`${t.accent}18`):(hov?t.surface3:t.surface2), color:accent?(hov?'#fff':t.accent):t.textSub, border:`1px solid ${accent?(hov?t.accent:`${t.accent}30`):t.border}`, borderRadius:t.r.md, cursor:'pointer', fontSize:12, fontFamily:t.font, fontWeight:500, transform:pressed?'scale(0.96)':'scale(1)', transition:t.trans, whiteSpace:'nowrap' }}>
      {children}
    </button>
  );
}
