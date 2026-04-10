import { useState, useRef, useCallback, useEffect } from 'react';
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
  const containerRef = useRef(null);
  const frameRef     = useRef(null);

  // Fetch role from Supabase directly — does not depend on Liveblocks auth
  useEffect(() => {
    supabase.from('presentation_users').select('role').eq('id', user.id).single()
      .then(({ data }) => { if (data?.role) setUserRole(data.role); });
  }, [user.id]);

  const currentSlide          = useStorage((root) => root.currentSlide);
  const presenterId           = useStorage((root) => root.presenterId);
  const presenterConnectionId = useStorage((root) => root.presenterConnectionId);
  const joined                = useStorage((root) => root.joined);
  const self                  = useSelf();
  const others                = useOthers();

  const isPresenter   = presenterConnectionId !== null && self?.connectionId === presenterConnectionId;
  const isJoined      = !!self?.id && (joined?.has(self.id) ?? false);
  const isParticipant = isPresenter || isJoined;
  const canJoin       = ['admin', 'copresenter'].includes(userRole);
  const sessionActive = !!presenterId;

  // Resolve presenter display name from Liveblocks presence (no stale storage needed)
  const presenterName = (() => {
    if (!presenterId) return '';
    if (self?.connectionId === presenterConnectionId) return self?.info?.name || '';
    return others.find(o => o.connectionId === presenterConnectionId)?.info?.name || 'Someone';
  })();

  const updateMyPresence = useUpdateMyPresence();

  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  // Start: claim presenter role and clear any previous co-presenters
  const startPresentation = useMutation(({ storage, self: me }) => {
    storage.set('presenterId', user.id);
    storage.set('presenterConnectionId', me.connectionId);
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
    if (nextPresenterId === self?.id) {
      promote();
    }
  }, [presenterId, presenterConnectionId, others, joined, self, isJoined, promote]);

  // Keyboard navigation when React (not iframe) has focus
  useEffect(() => {
    if (!isParticipant) return;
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
  }, [isParticipant, localSlide, slideCount, goToSlide]);

  // Always track slide from iframe — this is the source of truth for sidebar + nav
  const handleSlideChange = useCallback((idx) => {
    setLocalSlide(idx);
    if (isParticipant) goToSlide(idx);
  }, [isParticipant, goToSlide]);

  const handleMouseMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    updateMyPresence({ cursor: { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height } });
  }, [updateMyPresence]);

  const handleMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null });
  }, [updateMyPresence]);

  // Clicking a thumbnail navigates for everyone; only participant syncs others
  const handleSelect = useCallback((idx) => {
    setLocalSlide(idx);
    frameRef.current?.goTo(idx);
    if (isParticipant) goToSlide(idx);
  }, [isParticipant, goToSlide]);

  const handleReorder = useCallback((newOrder, newActivePos) => {
    frameRef.current?.reorder(newOrder);
    setSlideOrder(newOrder);
    localStorage.setItem(`deck-order:${slug}`, JSON.stringify(newOrder));
    setLocalSlide(newActivePos);
    if (isParticipant) goToSlide(newActivePos);
  }, [isParticipant, goToSlide, slug]);

  const myName = user.user_metadata?.full_name?.split(' ')[0]
    || user.email?.split('@')[0]
    || 'You';

  const handleStartPresentation = () => {
    // Call fullscreen FIRST — must stay within the user-gesture call stack
    containerRef.current?.requestFullscreen?.().catch(() => {});
    startPresentation();
  };

  const handleJoin = () => {
    joinSession();
  };

  const handleLeave = () => {
    leaveSession();
  };

  const active = localSlide;
  const total  = slideCount;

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
          height: 60, background: t.bg, borderBottom: `1px solid ${t.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 20px', flexShrink: 0, gap: 12, zIndex: 10,
        }}>
          {/* Left */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <MenuButton />
            <div style={{ width: 1, height: 16, background: t.border, flexShrink: 0 }} />
            <span style={{ fontSize: 13, color: t.textMuted, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {slug}
            </span>
          </div>

          {/* Center */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <NavButton onClick={navPrev} disabled={!isParticipant || active === 0} title="Previous (←)">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M7.5 9.5L4 6L7.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavButton>
            <span style={{ fontSize: 13, color: t.textMuted, fontVariantNumeric: 'tabular-nums', fontWeight: 500, minWidth: 44, textAlign: 'center' }}>
              {active + 1} / {total}
            </span>
            <NavButton onClick={navNext} disabled={!isParticipant || active === total - 1} title="Next (→)">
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
              isJoined={isJoined}
              canJoin={canJoin}
              presenterName={presenterName}
              onStart={handleStartPresentation}
              onJoin={handleJoin}
              onLeave={handleLeave}
              onEnd={endPresentation}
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
          <Thumbnails
            slug={slug}
            slideCount={slideCount}
            activeSlide={active}
            onSelect={handleSelect}
            onReorder={handleReorder}
            initialOrder={slideOrder}
          />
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
            <DrawingCanvas activeSlide={active} isParticipant={isParticipant} />
          </div>

          {isFullscreen && (
            <FullscreenOverlay
              active={active}
              total={total}
              isParticipant={isParticipant}
              onPrev={navPrev}
              onNext={navNext}
              onExit={() => document.exitFullscreen()}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Session widget ─────────────────────────────────────── */
function SessionControl({ sessionActive, isPresenter, isJoined, canJoin, presenterName, onStart, onJoin, onLeave, onEnd }) {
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

  // Session active, I can join (copresenter/admin role)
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

  // Pure viewer — no controls
  return null;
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
function MenuButton() {
  const [open, setOpen] = useState(false);
  const [hov,  setHov]  = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const items = [
    { label: 'Home',       icon: 'M3 9l4-4 4 4',  action: () => { window.location.href = '/'; } },
    { label: 'Admin',      icon: 'M2 4h10M2 8h7M2 12h10', action: () => { window.location.href = '/admin.html'; } },
    { label: 'Log out',    icon: 'M9 3H3v10h6M7 7h7m0 0l-2-2m2 2l-2 2', action: async () => { await supabase.auth.signOut(); window.location.href = '/'; } },
  ];

  return (
    <div ref={ref} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        onClick={() => setOpen(o => !o)}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{ display:'flex', alignItems:'center', justifyContent:'center', width:32, height:32, borderRadius:t.r.md, background: open || hov ? t.surface2 : 'transparent', border:`1px solid ${open || hov ? t.border : 'transparent'}`, cursor:'pointer', color: open ? t.text : hov ? t.textSub : t.textMuted, transition:t.trans, flexShrink:0 }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <circle cx="7" cy="2.5" r="1" fill="currentColor"/>
          <circle cx="7" cy="7"   r="1" fill="currentColor"/>
          <circle cx="7" cy="11.5" r="1" fill="currentColor"/>
        </svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, marginTop: 6,
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r.lg, padding: '4px', minWidth: 148,
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)', zIndex: 100,
        }}>
          {items.map(({ label, action }, i) => (
            <MenuItem key={i} label={label} isLast={label === 'Log out'} onClick={() => { setOpen(false); action(); }} />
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

function NavButton({ children, onClick, disabled, title }) {
  const [hov, setHov] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled} title={title} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      style={{ display:'flex', alignItems:'center', justifyContent:'center', width:30, height:30, borderRadius:t.r.md, background:hov&&!disabled?t.surface2:'transparent', border:`1px solid ${hov&&!disabled?t.border:'transparent'}`, cursor:disabled?'default':'pointer', color:disabled?t.textMuted:hov?t.text:t.textSub, opacity:disabled?0.3:1, transition:t.trans, flexShrink:0 }}>
      {children}
    </button>
  );
}

function TopBarButton({ children, onClick, accent = false, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} title={title} onMouseEnter={() => setHov(true)} onMouseLeave={() => { setHov(false); setPressed(false); }} onMouseDown={() => setPressed(true)} onMouseUp={() => setPressed(false)}
      style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', background:accent?(hov?t.accent:`${t.accent}18`):(hov?t.surface3:t.surface2), color:accent?(hov?'#fff':t.accent):t.textSub, border:`1px solid ${accent?(hov?t.accent:`${t.accent}30`):t.border}`, borderRadius:t.r.md, cursor:'pointer', fontSize:13, fontFamily:t.font, fontWeight:500, transform:pressed?'scale(0.96)':'scale(1)', transition:t.trans, whiteSpace:'nowrap' }}>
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

function FullscreenOverlay({ active, total, isParticipant, onPrev, onNext, onExit }) {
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

      <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.07)', margin: '0 3px' }} />

      <FSButton onClick={onExit} title="Exit fullscreen (Esc)">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M1.5 4.5V1.5h3M7.5 1.5h3v3M10.5 7.5v3h-3M4.5 10.5h-3v-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </FSButton>
    </div>
  );
}

function FSButton({ children, onClick, disabled, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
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
        background: hov && !disabled ? 'rgba(255,255,255,0.07)' : 'transparent',
        border: `1px solid ${hov && !disabled ? 'rgba(255,255,255,0.1)' : 'transparent'}`,
        color: disabled ? 'rgba(255,255,255,0.13)' : hov ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.4)',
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
