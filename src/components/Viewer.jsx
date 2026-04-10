import { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { useStorage, useMutation, useSelf, useOthers, useUpdateMyPresence, useBroadcastEvent, useEventListener } from '../liveblocks.config';
import { t } from '../tokens';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';
import PresenceBar from './PresenceBar';
import CursorOverlay from './CursorOverlay';
import DrawingCanvas from './DrawingCanvas';

function loadSavedOrder(slug) {
  try { return JSON.parse(localStorage.getItem(`deck-order:${slug}`)) || null; }
  catch { return null; }
}

export default function Viewer({ slug, user }) {
  const [slideCount,  setSlideCount]  = useState(1);
  const [slideOrder,  setSlideOrder]  = useState(() => loadSavedOrder(slug));
  const [deckReady,    setDeckReady]    = useState(false);
  const [loaderLeaving, setLoaderLeaving] = useState(false);
  const [loaderVisible, setLoaderVisible] = useState(true);
  const loaderStartRef = useRef(Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localSlide,  setLocalSlide]  = useState(0); // tracks current slide from iframe events
  const [userRole,    setUserRole]    = useState('viewer');
  const [drawMode,    setDrawMode]    = useState(false);
  const [thumbVersion, setThumbVersion] = useState(() => Number(localStorage.getItem('thumbV') || 2));
  const SIDEBAR_BP = 960;
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= SIDEBAR_BP);
  const [isNarrow,    setIsNarrow]    = useState(() => window.innerWidth < SIDEBAR_BP);
  const [toasts,          setToasts]          = useState([]);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const containerRef      = useRef(null);
  const frameRef          = useRef(null);
  const endTimerRef       = useRef(null);
  const prevJoinedKeysRef = useRef(null);       // Set<string> | null
  const prevPresenterIdRef = useRef(undefined); // undefined = uninitialised
  const joinedInfoRef     = useRef(new Map());  // userId → { name, avatar }
  const isFullscreenRef      = useRef(false);
  const sessionActiveRef     = useRef(false);
  const isJoinedRef          = useRef(false);
  const suppressLeaveDialogRef = useRef(false); // set before intentional exits to skip the dialog
  const showLeaveConfirmRef  = useRef(false);   // mirror of state, readable in stable effects

  const updateMyPresence = useUpdateMyPresence();

  const clearThumbCache = useCallback(() => {
    const v = Date.now();
    localStorage.setItem('thumbV', v);
    setThumbVersion(v);
  }, []);

  const addToast = useCallback((name, avatar, message) => {
    const id = Date.now() + Math.random();
    setToasts(ts => [...ts, { id, name, avatar, message, leaving: false }]);
    setTimeout(() => {
      setToasts(ts => ts.map(t => t.id === id ? { ...t, leaving: true } : t));
      setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 350);
    }, 4000);
  }, []);

  // Fetch role from Supabase directly — does not depend on Liveblocks auth
  useEffect(() => {
    supabase.from('presentation_users').select('role').eq('id', user.id).single()
      .then(({ data }) => {
        if (data?.role) {
          setUserRole(data.role);
          updateMyPresence({ role: data.role });
        }
      });
  }, [user.id, updateMyPresence]);

  const currentSlide          = useStorage((root) => root.currentSlide);
  const presenterId           = useStorage((root) => root.presenterId);
  const presenterConnectionId = useStorage((root) => root.presenterConnectionId);
  const joined                = useStorage((root) => root.joined);
  const storedOrder           = useStorage((root) => root.slideOrder);
  const self                  = useSelf();
  const others                = useOthers();

  const isPresenter   = presenterConnectionId !== null && self?.connectionId === presenterConnectionId;
  const isJoined      = !!user?.id && (joined?.has(user.id) ?? false);
  const isParticipant = isPresenter || isJoined;
  const canJoin       = ['admin', 'copresenter'].includes(userRole);
  const sessionActive = !!presenterId;

  // Resolve presenter display name from Liveblocks presence (no stale storage needed)
  const presenterName = (() => {
    if (!presenterId) return '';
    if (self?.connectionId === presenterConnectionId) return self?.info?.name || '';
    return others.find(o => o.connectionId === presenterConnectionId)?.info?.name || 'Someone';
  })();

  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  // Start: claim presenter role and clear any previous co-presenters
  const startPresentation = useMutation(({ storage, self: me }) => {
    storage.set('presenterId', user.id);
    storage.set('presenterConnectionId', me.connectionId);
    storage.set('currentSlide', 0);
    storage.get('joined').clear();
  }, [user.id]);

  // Join: add self to joined map with current timestamp
  const joinSession = useMutation(({ storage }) => {
    storage.get('joined').set(user.id, Date.now());
  }, [user.id]);

  // Leave: remove self from joined map
  const leaveSession = useMutation(({ storage }) => {
    storage.get('joined').delete(user.id);
  }, [user.id]);

  // End: clear presenter and all co-presenters
  const endPresentation = useMutation(({ storage }) => {
    storage.set('presenterId', null);
    storage.set('presenterConnectionId', null);
    storage.get('joined').clear();
  }, []);

  // Promote: self becomes presenter (called only by the winning co-presenter)
  const promote = useMutation(({ storage, self: me }) => {
    storage.set('presenterId', user.id);
    storage.set('presenterConnectionId', me.connectionId);
    storage.get('joined').delete(user.id);
  }, [user.id]);

  const updateSlideOrder = useMutation(({ storage }, order) => {
    storage.set('slideOrder', JSON.stringify(order));
  }, []);

  // Re-claim presenter role (used after page reload)
  const reClaimPresenter = useMutation(({ storage, self: me }) => {
    storage.set('presenterConnectionId', me.connectionId);
  }, []);

  // Auto-reclaim: if I am the stored presenter but my connectionId changed (e.g. after reload)
  // Only reclaim if the old presenter connection is offline — prevents stealing from own second tab
  useEffect(() => {
    if (!self?.connectionId) return;
    if (presenterId !== user.id) return;
    if (presenterConnectionId === self.connectionId) return;
    const presenterStillOnline = others.some(o => o.connectionId === presenterConnectionId);
    if (presenterStillOnline) return;
    reClaimPresenter();
  }, [presenterId, presenterConnectionId, self?.connectionId, user.id, reClaimPresenter, others]);

  // Show fullscreen gate after a delay when presenter is not in fullscreen (e.g. after reload)
  // Delay avoids flash during normal start where requestFullscreen fires immediately
  const [showResumeGate, setShowResumeGate] = useState(false);
  useEffect(() => {
    if (!isPresenter || isFullscreen) { setShowResumeGate(false); return; }
    const timer = setTimeout(() => setShowResumeGate(true), 500);
    return () => clearTimeout(timer);
  }, [isPresenter, isFullscreen]);

  // Sync iframe when Liveblocks currentSlide changes — anyone in fullscreen follows the presenter
  useEffect(() => {
    if (!isFullscreen) return;
    if (currentSlide !== null && currentSlide !== undefined) {
      frameRef.current?.goTo(currentSlide);
    }
  }, [currentSlide, isFullscreen]);

  // Sync slide order from Liveblocks storage (applies once deck is ready, and on every remote reorder)
  useEffect(() => {
    if (!storedOrder || !deckReady) return;
    try {
      const order = JSON.parse(storedOrder);
      setSlideOrder(order);
      frameRef.current?.reorder(order);
    } catch { /* ignore malformed */ }
  }, [storedOrder, deckReady]);

  // Show/hide deck's own toolbars based on fullscreen state
  useEffect(() => {
    const onChange = () => {
      const fs = !!document.fullscreenElement;
      setIsFullscreen(fs);
      if (!fs) {
        setDrawMode(false);
        // Co-presenter exited via Escape (or other native method) — ask if they want to leave
        if (isJoinedRef.current && !suppressLeaveDialogRef.current && !showLeaveConfirmRef.current) {
          showLeaveConfirmRef.current = true;
          setShowLeaveConfirm(true);
        }
        suppressLeaveDialogRef.current = false;
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Auto-collapse sidebar below breakpoint
  useEffect(() => {
    const handler = () => {
      const narrow = window.innerWidth < SIDEBAR_BP;
      setIsNarrow(narrow);
      setSidebarOpen(!narrow);
    };
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  useEffect(() => {
    frameRef.current?.setEmbedMode(true);
  }, [isFullscreen]);

  // Blur-out transition: background goes transparent instantly, blur 24→0 over 600ms
  useEffect(() => {
    if (!deckReady) return;
    setLoaderLeaving(true);
    const timer = setTimeout(() => setLoaderVisible(false), 700);
    return () => clearTimeout(timer);
  }, [deckReady]);

  // Prevent page scroll while viewer is mounted
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // Auto-promote: if presenter goes offline, first co-presenter takes over
  useEffect(() => {
    if (!presenterId || presenterConnectionId === null) return;
    const presenterOnline =
      self?.connectionId === presenterConnectionId ||
      others.some(o => o.connectionId === presenterConnectionId);
    if (presenterOnline || !isJoined) return;

    // Deterministic: sort by timestamp asc, userId as tiebreaker
    const entries = [...(joined?.entries() ?? [])]
      .sort(([idA, tsA], [idB, tsB]) => tsA !== tsB ? tsA - tsB : idA.localeCompare(idB));
    const nextPresenterId = entries[0]?.[0];

    // Only the elected co-presenter writes to storage
    if (nextPresenterId === user?.id) {
      promote();
    }
  }, [presenterId, presenterConnectionId, others, joined, self, isJoined, promote]);

  // Exit fullscreen for everyone when session ends
  useEffect(() => {
    if (!sessionActive && isFullscreen) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [sessionActive, isFullscreen]);

  // Auto-end: if all participants go offline, end the session after a grace period.
  // Covers: presenter closes tab with no co-presenters, everyone leaves simultaneously,
  // and zombie sessions found when joining an abandoned room.
  useEffect(() => {
    if (!sessionActive) {
      clearTimeout(endTimerRef.current);
      endTimerRef.current = null;
      return;
    }

    const presenterOnline =
      self?.connectionId === presenterConnectionId ||
      others.some(o => o.connectionId === presenterConnectionId);

    const anyCoPresenterOnline = [...(joined?.entries() ?? [])].some(([uid]) =>
      self?.presence?.userId === uid ||
      others.some(o => o.presence?.userId === uid)
    );

    if (presenterOnline || anyCoPresenterOnline) {
      clearTimeout(endTimerRef.current);
      endTimerRef.current = null;
      return;
    }

    // All participants gone — start 10s grace period (covers brief reconnects)
    if (!endTimerRef.current) {
      endTimerRef.current = setTimeout(() => {
        endTimerRef.current = null;
        endPresentation();
      }, 10000);
    }
  }, [sessionActive, presenterConnectionId, self, others, joined, endPresentation]);

  // Keep refs in sync for use inside stable callbacks
  useEffect(() => { isFullscreenRef.current   = isFullscreen;   }, [isFullscreen]);
  useEffect(() => { sessionActiveRef.current  = sessionActive;  }, [sessionActive]);
  useEffect(() => { isJoinedRef.current       = isJoined;       }, [isJoined]);

  // Build a lookup of userId → { name, avatar } so we can identify users even after they disconnect
  useEffect(() => {
    const map = joinedInfoRef.current;
    for (const other of others) {
      const uid = other.presence?.userId;
      if (uid) map.set(uid, {
        name:   other.info?.name   || other.presence?.name   || 'Someone',
        avatar: other.info?.avatar || other.presence?.avatar || '',
      });
    }
    if (self?.presence?.userId) {
      map.set(self.presence.userId, {
        name:   self.info?.name   || self.presence?.name   || 'You',
        avatar: self.info?.avatar || self.presence?.avatar || '',
      });
    }
  }, [others, self]);

  // Toast: co-presenter joins or leaves
  useEffect(() => {
    if (!joined) return;
    const currentKeys = new Set();
    for (const [uid] of joined) currentKeys.add(uid);

    if (prevJoinedKeysRef.current === null) {
      prevJoinedKeysRef.current = currentKeys;
      return;
    }
    const prev = prevJoinedKeysRef.current;
    prevJoinedKeysRef.current = currentKeys;

    if (!isFullscreenRef.current) return;

    for (const uid of currentKeys) {
      if (!prev.has(uid)) {
        const info = joinedInfoRef.current.get(uid) || { name: 'Someone', avatar: '' };
        addToast(info.name, info.avatar, 'joined as co-presenter');
      }
    }
    if (sessionActiveRef.current) {
      for (const uid of prev) {
        if (!currentKeys.has(uid)) {
          const info = joinedInfoRef.current.get(uid) || { name: 'Someone', avatar: '' };
          addToast(info.name, info.avatar, 'left the session');
        }
      }
    }
  }, [joined, addToast]);

  // Toast: presenter ownership transferred
  useEffect(() => {
    if (prevPresenterIdRef.current === undefined) {
      prevPresenterIdRef.current = presenterId;
      return;
    }
    const prev = prevPresenterIdRef.current;
    prevPresenterIdRef.current = presenterId;

    if (!isFullscreenRef.current || !presenterId || !prev || presenterId === prev) return;

    const info = joinedInfoRef.current.get(presenterId) || { name: 'Someone', avatar: '' };
    addToast(info.name, info.avatar, 'is now presenting');
  }, [presenterId, addToast]);

  // Keyboard navigation when React (not iframe) has focus
  useEffect(() => {
    if (!isParticipant || !isFullscreen) return;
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
  }, [isParticipant, isFullscreen, localSlide, slideCount, goToSlide]);

  // Always track slide from iframe — this is the source of truth for sidebar + nav
  const handleSlideChange = useCallback((idx) => {
    setLocalSlide(idx);
    if (isParticipant && isFullscreen) goToSlide(idx);
  }, [isParticipant, isFullscreen, goToSlide]);

  const handleMouseMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    updateMyPresence({ cursor: { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height } });
  }, [updateMyPresence]);

  const handleMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null });
  }, [updateMyPresence]);

  // Clicking a thumbnail navigates locally; only participant in fullscreen syncs others
  const handleSelect = useCallback((idx) => {
    setLocalSlide(idx);
    frameRef.current?.goTo(idx);
    if (isParticipant && isFullscreen) goToSlide(idx);
  }, [isParticipant, isFullscreen, goToSlide]);

  const handleReorder = useCallback((newOrder, newActivePos) => {
    frameRef.current?.reorder(newOrder);
    setSlideOrder(newOrder);
    localStorage.setItem(`deck-order:${slug}`, JSON.stringify(newOrder));
    setLocalSlide(newActivePos);
    if (isParticipant) {
      goToSlide(newActivePos);
      updateSlideOrder(newOrder);
    }
  }, [isParticipant, goToSlide, slug, updateSlideOrder]);

  const myName = user.user_metadata?.full_name?.split(' ')[0]
    || user.email?.split('@')[0]
    || 'You';

  const handleStartPresentation = () => {
    // Call fullscreen FIRST — must stay within the user-gesture call stack
    containerRef.current?.requestFullscreen?.().catch(() => {});
    frameRef.current?.goTo(0);
    setLocalSlide(0);
    startPresentation();
  };

  const handleJoin = () => {
    containerRef.current?.requestFullscreen?.().catch(() => {});
    joinSession();
  };

  const handleLeave = () => {
    leaveSession();
  };

  // Co-presenter exit fullscreen button — show confirm instead of immediately exiting
  const handleExitFS = useCallback(() => {
    if (isJoined) {
      showLeaveConfirmRef.current = true;
      setShowLeaveConfirm(true);
    } else {
      document.exitFullscreen?.();
    }
  }, [isJoined]);

  // "Stay in presentation" — re-enter fullscreen if it was already exited (e.g. Escape)
  const handleStay = useCallback(() => {
    showLeaveConfirmRef.current = false;
    setShowLeaveConfirm(false);
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    }
  }, []);

  // "Leave presentation" — exit session; also exit fullscreen if still in it (button path)
  const handleLeaveSession = useCallback(() => {
    suppressLeaveDialogRef.current = true;
    leaveSession();
    if (document.fullscreenElement) document.exitFullscreen?.();
    showLeaveConfirmRef.current = false;
    setShowLeaveConfirm(false);
  }, [leaveSession]);

  const handleEnterFullscreen = () => {
    containerRef.current?.requestFullscreen?.().catch(() => {});
  };

  const active    = localSlide;
  const total     = slideCount;
  const userName  = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Anonymous';
  const DRAW_PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];
  const drawColor = DRAW_PALETTE[(userName || 'Anonymous').charCodeAt(0) % DRAW_PALETTE.length];
  const toggleDraw = useCallback(() => setDrawMode(d => !d), []);

  const navPrev = () => { if (!isParticipant) return; const p = Math.max(active - 1, 0); if (p !== active) goToSlide(p); };
  const navNext = () => { if (!isParticipant) return; const n = Math.min(active + 1, total - 1); if (n !== active) goToSlide(n); };

  return (
    <div
      ref={containerRef}
      style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: t.bg, fontFamily: t.font, overflow: 'hidden', overscrollBehavior: 'none', position: 'relative' }}
    >
      {/* Top bar */}
      {!isFullscreen && (
        <div style={{
          height: 64, background: t.bg, borderBottom: `1px solid ${t.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 16px', flexShrink: 0, gap: 12, zIndex: 10,
        }}>
          {/* Left */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
            {isNarrow && <SidebarToggle open={sidebarOpen} onClick={() => setSidebarOpen(o => !o)} />}
            <MenuButton onClearThumbCache={clearThumbCache} />
          </div>

          {/* Center */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <PresenceBar />
          </div>

          {/* Right */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <SessionControl
              sessionActive={sessionActive}
              isPresenter={isPresenter}
              isJoined={isJoined}
              canJoin={canJoin}
              isFullscreen={isFullscreen}
              presenterName={presenterName}
              onStart={handleStartPresentation}
              onJoin={handleJoin}
              onLeave={handleLeave}
              onEnd={endPresentation}
              onFullscreen={handleEnterFullscreen}
            />
          </div>
        </div>
      )}

      {/* Loader — solid black while loading; blur 24→0 on leave, no opacity */}
      {loaderVisible && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 9000,
          background:           loaderLeaving ? 'transparent' : '#000',
          backdropFilter:       `blur(${loaderLeaving ? 0 : 6}px)`,
          WebkitBackdropFilter: `blur(${loaderLeaving ? 0 : 6}px)`,
          transition:    loaderLeaving ? 'background 600ms ease, backdrop-filter 600ms ease, -webkit-backdrop-filter 600ms ease' : 'none',
          pointerEvents: loaderLeaving ? 'none' : 'auto',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            opacity: loaderLeaving ? 0 : 1, transition: loaderLeaving ? 'opacity 300ms ease' : 'none' }}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%',
              border: `2px solid ${t.surface3}`,
              borderTopColor: t.accent,
              animation: 'spin 0.7s linear infinite',
              willChange: 'transform',
            }} />
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {!isFullscreen && (
          <div style={{
            maxWidth: sidebarOpen ? 252 : 0,
            overflow: 'hidden',
            flexShrink: 0,
            transition: 'max-width 280ms cubic-bezier(0.32,0.72,0,1)',
          }}>
            <div style={{
              width: 252,
              height: '100%',
              transform: sidebarOpen ? 'translateX(0)' : 'translateX(-100%)',
              opacity: sidebarOpen ? 1 : 0,
              transition: 'transform 280ms cubic-bezier(0.32,0.72,0,1), opacity 200ms ease',
            }}>
              <Thumbnails
                slug={slug}
                slideCount={slideCount}
                activeSlide={active}
                onSelect={handleSelect}
                onReorder={handleReorder}
                initialOrder={slideOrder}
                thumbV={thumbVersion}
              />
            </div>
          </div>
        )}
        {/* Centering wrapper — fills remaining space */}
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          padding: isFullscreen ? 0 : '16px 24px 24px 24px',
          background: '#000',
          minWidth: 0,
        }}>
          {/* Slide block — 16:9, shrinks to fit both axes */}
          <div
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            style={{
              position: 'relative',
              width: '100%',
              maxHeight: '100%',
              aspectRatio: '16 / 9',
              borderRadius: isFullscreen ? 0 : 24,
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            <SlideFrame ref={frameRef} slug={slug} onSlideChange={handleSlideChange} onDeckInfo={(count) => {
              setSlideCount(count);
              const MIN_MS = 500;
              const elapsed = Date.now() - loaderStartRef.current;
              const delay = Math.max(0, MIN_MS - elapsed);
              setTimeout(() => setDeckReady(true), delay);
            }} initialOrder={slideOrder} />
            <CursorOverlay />
            <DrawingCanvas
              activeSlide={active}
              drawMode={drawMode}
              userName={userName}
            />
          </div>

          {isFullscreen && (
            <FullscreenOverlay
              active={active}
              total={total}
              isParticipant={isParticipant}
              onPrev={navPrev}
              onNext={navNext}
              onExit={handleExitFS}
              drawMode={drawMode}
              onToggleDraw={toggleDraw}
              drawColor={drawColor}
            />
          )}
          {showLeaveConfirm && createPortal(
            <LeaveConfirmDialog onStay={handleStay} onLeave={handleLeaveSession} />,
            document.body
          )}
          {isFullscreen && toasts.length > 0 && <ToastStack toasts={toasts} />}
        </div>
      </div>
      {showResumeGate && (
        <ResumeGate onResume={handleEnterFullscreen} onEnd={endPresentation} />
      )}
    </div>
  );
}

/* ── Resume gate (shown after reload when presenter not in fullscreen) ── */
function ResumeGate({ onResume, onEnd }) {
  return (
    <div
      onClick={onResume}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.92)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 20, cursor: 'pointer', userSelect: 'none',
      }}
    >
      <div style={{
        width: 56, height: 56, borderRadius: '50%',
        background: t.accent, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M5 3.5L16.5 10 5 16.5V3.5Z" fill="#fff"/>
        </svg>
      </div>
      <span style={{ fontSize: 15, fontWeight: 600, color: '#fff', fontFamily: t.font }}>
        Click to resume presentation
      </span>
      <button
        onClick={(e) => { e.stopPropagation(); onEnd(); }}
        style={{
          marginTop: 4, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)',
          cursor: 'pointer', fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.55)',
          fontFamily: t.font, padding: '7px 16px', borderRadius: t.r.md,
          transition: 'background 150ms ease, color 150ms ease',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = 'rgba(255,255,255,0.55)'; }}
      >
        End presentation
      </button>
    </div>
  );
}

/* ── Session widget ─────────────────────────────────────── */
function SessionControl({ sessionActive, isPresenter, isJoined, canJoin, isFullscreen, presenterName, onStart, onJoin, onLeave, onEnd, onFullscreen }) {
  // No active session — only copresenter/admin can start
  if (!sessionActive) {
    if (!canJoin) return null;
    return (
      <TopBarButton onClick={onStart} accent>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2 1.5L8.5 5L2 8.5V1.5Z" fill="currentColor"/>
        </svg>
        Start presentation
      </TopBarButton>
    );
  }

  // I am the presenter
  if (isPresenter) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 10px', background: `${t.accent}18`, border: `1px solid ${t.accent}30`, borderRadius: t.r.md }}>
          <LiveDot />
          <span style={{ fontSize: 11, fontWeight: 600, color: t.accent, letterSpacing: '0.04em' }}>Presenting</span>
        </div>
        {!isFullscreen && (
          <TopBarButton onClick={onFullscreen} title="Enter fullscreen">
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M1 4V1.5A.5.5 0 0 1 1.5 1H4M7 1h2.5a.5.5 0 0 1 .5.5V4M10 7v2.5a.5.5 0 0 1-.5.5H7M4 10H1.5a.5.5 0 0 1-.5-.5V7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
            </svg>
          </TopBarButton>
        )}
        <TopBarButton onClick={onEnd}>End</TopBarButton>
      </div>
    );
  }

  // I have joined as co-presenter
  if (isJoined) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '3px 10px', background: t.surface2, border: `1px solid ${t.border}`, borderRadius: t.r.md }}>
          <div style={{ width: 5, height: 5, borderRadius: '50%', background: t.accent }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: t.textSub, letterSpacing: '0.04em' }}>Co-presenter</span>
        </div>
        <TopBarButton onClick={onLeave}>Leave</TopBarButton>
      </div>
    );
  }

  // Session active, I can join
  if (canJoin) {
    return (
      <TopBarButton onClick={onJoin} accent>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M3.5 1.5H2a.5.5 0 0 0-.5.5v6a.5.5 0 0 0 .5.5h1.5M6.5 7L8.5 5 6.5 3M8.5 5H4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Join {presenterName ? `${presenterName}'s session` : 'session'}
      </TopBarButton>
    );
  }

  // Pure viewer — show fullscreen button to watch
  return (
    <TopBarButton onClick={onFullscreen} title="Watch in fullscreen">
      <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
        <path d="M1 4V1.5A.5.5 0 0 1 1.5 1H4M7 1h2.5a.5.5 0 0 1 .5.5V4M10 7v2.5a.5.5 0 0 1-.5.5H7M4 10H1.5a.5.5 0 0 1-.5-.5V7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
      </svg>
      Watch
    </TopBarButton>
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
function MenuButton({ onClearThumbCache }) {
  const [open,       setOpen]       = useState(false);
  const [hov,        setHov]        = useState(false);
  const [showLogout, setShowLogout] = useState(false);
  const [dropPos,    setDropPos]    = useState({ top: 0, left: 0 });
  const btnRef      = useRef(null);
  const dropRef     = useRef(null);

  // Close on outside click — must include portal content in the check
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      const inBtn  = btnRef.current?.contains(e.target);
      const inDrop = dropRef.current?.contains(e.target);
      if (!inBtn && !inDrop) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleToggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setDropPos({ top: r.bottom + 6, left: r.left });
    }
    setOpen(o => !o);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const mainItems = [
    { label: 'Home',    action: () => { window.location.href = '/'; } },
    { label: 'Admin',   action: () => { window.location.href = '/admin.html'; } },
    { label: 'Log out', action: () => { setShowLogout(true); } },
  ];

  const devItems = [
    { label: 'Clear thumbnail cache', action: onClearThumbCache },
  ];

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <button
        ref={btnRef}
        onClick={handleToggle}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{ display:'flex', alignItems:'center', gap:8, height:32, padding:'0 10px 0 12px', borderRadius:t.r.md, background: open || hov ? t.surface3 : t.surface2, border:`1px solid ${t.border}`, cursor:'pointer', color: t.text, transition:t.trans, flexShrink:0, maxWidth: 200 }}
      >
        <span style={{ fontSize:13, fontWeight:500, fontFamily:t.font, whiteSpace:'nowrap' }}>Menu</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink:0, opacity: open ? 1 : 0.6, transform: open ? 'rotate(180deg)' : 'none', transition:t.trans }}>
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {open && createPortal(
        <div ref={dropRef} style={{
          position: 'fixed', top: dropPos.top, left: dropPos.left,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.lg, padding: '4px', minWidth: 160,
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)', zIndex: 9000,
        }}>
          {mainItems.map(({ label, action }, i) => (
            <MenuItem key={i} label={label} isLast={label === 'Log out'} onClick={() => { setOpen(false); action(); }} />
          ))}
          <div style={{ height:1, background:t.border, margin:'4px 0' }}/>
          <MenuItemFlyout label="Development" items={devItems} onSelect={(action) => { setOpen(false); action(); }} />
        </div>,
        document.body
      )}

      {showLogout && createPortal(
        <ConfirmLogoutDialog onConfirm={handleLogout} onCancel={() => setShowLogout(false)} />,
        document.body
      )}
    </div>
  );
}

function ConfirmLogoutDialog({ onConfirm, onCancel }) {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: 16, padding: '28px 28px 24px',
          width: 340, boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
          display: 'flex', flexDirection: 'column', gap: 20,
        }}
      >
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          background: 'rgba(255,107,107,0.12)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M7 3H3.5A.5.5 0 0 0 3 3.5v13a.5.5 0 0 0 .5.5H7M13 6l4 4-4 4M7 10h10" stroke="#ff6b6b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 16, fontWeight: 600, color: t.text, fontFamily: t.font }}>Log out?</span>
          <span style={{ fontSize: 13, color: t.textMuted, fontFamily: t.font, lineHeight: 1.55 }}>
            You will be signed out and redirected to the login page.
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '8px 16px', borderRadius: t.r.md,
              background: t.surface3, border: `1px solid ${t.border}`,
              color: t.textSub, fontSize: 13, fontWeight: 500,
              fontFamily: t.font, cursor: 'pointer', transition: t.trans,
            }}
          >
            Cancel
          </button>
          <button
            onClick={async () => { setLoading(true); await onConfirm(); }}
            disabled={loading}
            style={{
              padding: '8px 18px', borderRadius: t.r.md,
              background: '#e05454', border: 'none',
              color: '#fff', fontSize: 13, fontWeight: 600,
              fontFamily: t.font, cursor: loading ? 'default' : 'pointer',
              opacity: loading ? 0.7 : 1, transition: t.trans,
            }}
          >
            {loading ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      </div>
    </div>
  );
}

function MenuItemFlyout({ label, items, onSelect }) {
  const [hov, setHov] = useState(false);
  return (
    <div style={{ position: 'relative' }} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      <button style={{
        display:'flex', alignItems:'center', justifyContent:'space-between',
        width:'100%', padding:'7px 10px', borderRadius: t.r.md,
        background: hov ? t.surface3 : 'transparent', border:'none',
        cursor:'pointer', color: hov ? t.text : t.textSub,
        fontSize:13, fontFamily:t.font, fontWeight:500, textAlign:'left',
        transition:t.trans, whiteSpace:'nowrap',
      }}>
        {label}
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ flexShrink:0, opacity:0.5, marginLeft:8 }}>
          <path d="M3.5 2L7 5L3.5 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>
      {hov && (
        <div style={{
          position:'absolute', top:-4, left:'100%', marginLeft:4,
          background: t.surface1, border:`1px solid ${t.border}`,
          borderRadius: t.r.lg, padding:'4px', minWidth:200,
          boxShadow:'0 8px 24px rgba(0,0,0,0.4)', zIndex:200,
        }}>
          {items.map(({ label: lbl, action }, i) => (
            <MenuItem key={i} label={lbl} onClick={() => onSelect(action)} />
          ))}
        </div>
      )}
    </div>
  );
}

function MenuItem({ label, isLast, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <>
      {isLast && <div style={{ height: 1, background: t.border, margin: '4px 0' }} />}
      <button
        onClick={onClick}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{ display:'flex', alignItems:'center', width:'100%', padding:'7px 10px', borderRadius: t.r.md, background: hov ? t.surface3 : 'transparent', border:'none', cursor:'pointer', color: isLast && hov ? '#ff6b6b' : hov ? t.text : t.textSub, fontSize:13, fontFamily:t.font, fontWeight:500, textAlign:'left', transition:t.trans, whiteSpace:'nowrap' }}
      >
        {label}
      </button>
    </>
  );
}

function SidebarToggle({ open, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      title={open ? 'Hide sidebar' : 'Show sidebar'}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 32, height: 32, borderRadius: t.r.md, flexShrink: 0,
        background: open ? t.surface3 : hov ? t.surface3 : t.surface2,
        border: `1px solid ${t.border}`,
        color: open || hov ? t.text : t.textSub,
        cursor: 'pointer', transition: t.trans,
      }}
    >
      <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
        <rect x="0.75" y="0.75" width="13.5" height="13.5" rx="2.25" stroke="currentColor" strokeWidth="1.25"/>
        <line x1="4.75" y1="0.75" x2="4.75" y2="14.25" stroke="currentColor" strokeWidth="1.25"/>
        {open && <>
          <line x1="6.75" y1="4.5"  x2="13" y2="4.5"  stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.45"/>
          <line x1="6.75" y1="7.5"  x2="13" y2="7.5"  stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.45"/>
          <line x1="6.75" y1="10.5" x2="11" y2="10.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.45"/>
        </>}
      </svg>
    </button>
  );
}

function NavButton({ children, onClick, disabled, title }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled} title={title} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{ display:'flex', alignItems:'center', justifyContent:'center', width:32, height:32, borderRadius:t.r.md, background:hov&&!disabled?t.surface3:t.surface2, border:`1px solid ${t.border}`, cursor:disabled?'default':'pointer', color:disabled?t.textMuted:hov?t.text:t.textSub, opacity:disabled?0.35:1, transition:t.trans, flexShrink:0 }}>
      {children}
    </button>
  );
}

function TopBarButton({ children, onClick, accent = false, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} title={title} onMouseEnter={() => setHov(true)} onMouseLeave={() => { setHov(false); setPressed(false); }} onMouseDown={() => setPressed(true)} onMouseUp={() => setPressed(false)}
      style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', background:accent?(hov?t.accent:`${t.accent}18`):(hov?t.surface3:t.surface2), color:accent?(hov?'#fff':t.accent):t.text, border:`1px solid ${accent?(hov?t.accent:`${t.accent}30`):t.border}`, borderRadius:t.r.md, cursor:'pointer', fontSize:13, fontFamily:t.font, fontWeight:500, transform:pressed?'scale(0.96)':'scale(1)', transition:t.trans, whiteSpace:'nowrap' }}>
      {children}
    </button>
  );
}

/* ── Fullscreen toolbar ─────────────────────────────────── */
function runConfetti() {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999;';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const COLORS = ['#f06840', '#f2f2f2', '#aaa', '#f0c040', '#60c0f0', '#c06af0'];
  const cx = canvas.width / 2, cy = canvas.height / 2;
  const DURATION = 2800;
  const particles = Array.from({ length: 130 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 9;
    const sz = 4 + Math.random() * 6;
    return {
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 5,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      w: sz, h: sz * (0.35 + Math.random() * 0.65),
      rot: Math.random() * 360,
      rotV: (Math.random() - 0.5) * 9,
    };
  });
  const start = performance.now();
  function frame(ts) {
    const elapsed = ts - start;
    if (elapsed >= DURATION) { canvas.remove(); return; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const progress = elapsed / DURATION;
    particles.forEach(p => {
      p.vy += 0.18;
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.99; p.rot += p.rotV;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress * 1.2);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function FullscreenOverlay({ active, total, isParticipant, onPrev, onNext, onExit, drawMode, onToggleDraw, drawColor }) {
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef(null);
  const pillRef = useRef(null);
  const broadcast = useBroadcastEvent();

  useEffect(() => {
    const PILL_L = 28, PILL_B = 28, PILL_W = 252, PILL_H = 44;
    const onMove = (e) => {
      const rl = PILL_L, rr = PILL_L + PILL_W;
      const rt = window.innerHeight - PILL_B - PILL_H;
      const rb = window.innerHeight - PILL_B;
      const dx = Math.max(rl - e.clientX, 0, e.clientX - rr);
      const dy = Math.max(rt - e.clientY, 0, e.clientY - rb);
      const near = Math.sqrt(dx * dx + dy * dy) < 400;
      if (near) {
        setVisible(true);
        clearTimeout(hideTimer.current);
        hideTimer.current = null;
      } else if (!hideTimer.current) {
        hideTimer.current = setTimeout(() => { setVisible(false); hideTimer.current = null; }, 1000);
      }
    };
    window.addEventListener('mousemove', onMove);
    return () => { window.removeEventListener('mousemove', onMove); clearTimeout(hideTimer.current); };
  }, []);

  useEventListener(({ event }) => {
    if (event.type === 'CONFETTI') runConfetti();
  });

  const fireConfetti = () => {
    runConfetti();
    broadcast({ type: 'CONFETTI' });
  };

  return (
    <div
      ref={pillRef}
      style={{
        position: 'fixed', bottom: 28, left: 28,
        transform: `translateY(${visible ? 0 : 14}px)`,
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
        transition: 'opacity 280ms cubic-bezier(0.32,0.72,0,1), transform 280ms cubic-bezier(0.32,0.72,0,1)',
        display: 'flex', alignItems: 'center', gap: 2,
        padding: '5px 6px',
        borderRadius: 14,
        background: 'rgba(17,17,17,0.88)',
        backdropFilter: 'blur(28px)',
        WebkitBackdropFilter: 'blur(28px)',
        border: '1px solid rgba(255,255,255,0.09)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07), 0 12px 48px rgba(0,0,0,0.8)',
        zIndex: 9998,
        userSelect: 'none',
      }}
    >
      <FSButton onClick={onPrev} disabled={!isParticipant || active === 0} title="Previous (←)">
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
          <path d="M7 9L3.5 5.5L7 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </FSButton>

      <span style={{
        fontSize: 12, color: 'rgba(255,255,255,0.4)', fontVariantNumeric: 'tabular-nums',
        fontWeight: 600, letterSpacing: '0.02em', minWidth: 50, textAlign: 'center',
        fontFamily: t.font,
      }}>
        {active + 1} / {total}
      </span>

      <FSButton onClick={onNext} disabled={!isParticipant || active === total - 1} title="Next (→)">
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
          <path d="M4 2L7.5 5.5L4 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </FSButton>

      <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.07)', margin: '0 3px' }} />

      <FSButton onClick={fireConfetti} title="Confetti 🎉">
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
          <path d="M6.5 1.5v1.5M6.5 10v1.5M1.5 6.5H3M10 6.5h1.5M3.2 3.2l1.06 1.06M8.74 8.74l1.06 1.06M3.2 9.8l1.06-1.06M8.74 4.26l1.06-1.06" stroke={t.accent} strokeWidth="1.35" strokeLinecap="round"/>
          <circle cx="6.5" cy="6.5" r="2" stroke={t.accent} strokeWidth="1.35"/>
        </svg>
      </FSButton>

      <FSButton onClick={onToggleDraw} title={drawMode ? 'Stop drawing' : 'Draw'} active={drawMode} activeColor={drawColor}>
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
          <path d="M11.5 2.5a1.414 1.414 0 0 1 2 2L5 13H3v-2L11.5 2.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </FSButton>

      <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.07)', margin: '0 3px' }} />

      <FSButton onClick={onExit} title="Exit fullscreen (Esc)">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M1.5 4.5V1.5h3M7.5 1.5h3v3M10.5 7.5v3h-3M4.5 10.5h-3v-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </FSButton>
    </div>
  );
}

/* ── Leave presentation confirm ─────────────────────────── */
function LeaveConfirmDialog({ onStay, onLeave }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onStay();
      if (e.key === 'Enter')  onLeave();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onStay, onLeave]);

  return (
    <div
      onClick={onStay}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: 16, padding: '28px 28px 24px',
          width: 340, boxShadow: '0 20px 60px rgba(0,0,0,0.7)',
          display: 'flex', flexDirection: 'column', gap: 20,
        }}
      >
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          background: 'rgba(255,255,255,0.06)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M10 3H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h5M14 13l3-3-3-3M7 10h10" stroke={t.text} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 16, fontWeight: 600, color: t.text, fontFamily: t.font }}>
            Leave presentation?
          </span>
          <span style={{ fontSize: 13, color: t.textMuted, fontFamily: t.font, lineHeight: 1.55 }}>
            You'll be removed from the co-presenter session. The presentation will continue for others.
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            onClick={onStay}
            style={{
              padding: '8px 16px', borderRadius: t.r.md,
              background: t.surface3, border: `1px solid ${t.border}`,
              color: t.text, fontSize: 13, fontWeight: 500,
              fontFamily: t.font, cursor: 'pointer', transition: t.trans,
            }}
          >
            Stay
          </button>
          <button
            onClick={onLeave}
            style={{
              padding: '8px 18px', borderRadius: t.r.md,
              background: '#e05454', border: 'none',
              color: '#fff', fontSize: 13, fontWeight: 600,
              fontFamily: t.font, cursor: 'pointer', transition: t.trans,
            }}
          >
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Presence toasts ─────────────────────────────────────── */
const TOAST_PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];
function getAvatarColor(name) {
  return TOAST_PALETTE[(name || '').charCodeAt(0) % TOAST_PALETTE.length];
}

function ToastStack({ toasts }) {
  return (
    <>
      <style>{`
        @keyframes toastIn  { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
        @keyframes toastOut { from { opacity:1; transform:translateY(0);    } to { opacity:0; transform:translateY(6px); } }
      `}</style>
      <div style={{
        position: 'absolute', bottom: 84, right: 20,
        display: 'flex', flexDirection: 'column', gap: 8,
        pointerEvents: 'none', zIndex: 300,
      }}>
        {toasts.map(toast => <ToastItem key={toast.id} {...toast} />)}
      </div>
    </>
  );
}

function ToastItem({ name, avatar, message, leaving }) {
  const color   = getAvatarColor(name);
  const initial = (name || '?').charAt(0).toUpperCase();
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '8px 14px 8px 8px',
      background: 'rgba(22,18,30,0.88)',
      border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: 12,
      backdropFilter: 'blur(14px)',
      WebkitBackdropFilter: 'blur(14px)',
      boxShadow: '0 4px 20px rgba(0,0,0,0.55)',
      animation: leaving ? 'toastOut 300ms ease forwards' : 'toastIn 250ms cubic-bezier(0.32,0.72,0,1)',
      whiteSpace: 'nowrap',
    }}>
      <div style={{
        width: 30, height: 30, borderRadius: '50%',
        background: color, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 700, color: '#fff', fontFamily: t.font,
        overflow: 'hidden', position: 'relative',
      }}>
        {initial}
        {avatar && (
          <img src={avatar} alt=""
            onError={(e) => { e.target.style.display = 'none'; }}
            style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', borderRadius:'50%' }}
          />
        )}
      </div>
      <div style={{ display:'flex', flexDirection:'column', gap:1 }}>
        <span style={{ fontSize:13, fontWeight:600, color:'#fff', fontFamily:t.font }}>{name}</span>
        <span style={{ fontSize:11, color:'rgba(255,255,255,0.5)', fontFamily:t.font }}>{message}</span>
      </div>
    </div>
  );
}

function FSButton({ children, onClick, disabled, title, active, activeColor }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  const bg = active
    ? (hov ? activeColor + 'cc' : activeColor)
    : hov && !disabled ? 'rgba(255,255,255,0.07)' : 'transparent';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 32, height: 32, borderRadius: 9,
        background: bg,
        border: `1px solid ${active ? 'transparent' : hov && !disabled ? 'rgba(255,255,255,0.1)' : 'transparent'}`,
        color: disabled ? 'rgba(255,255,255,0.13)' : active ? 'rgba(0,0,0,0.75)' : hov ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.4)',
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.91)' : 'scale(1)',
        transition: 'background 150ms cubic-bezier(0.32,0.72,0,1), border-color 150ms cubic-bezier(0.32,0.72,0,1), color 150ms cubic-bezier(0.32,0.72,0,1), transform 120ms cubic-bezier(0.32,0.72,0,1)',
        flexShrink: 0,
      }}
    >
      {children}
    </button>
  );
}
